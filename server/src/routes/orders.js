import { Router } from 'express';
import { wrap, badRequest, forbidden, notFound, conflict, planLimit } from '../errors.js';
import { check } from '../validate.js';
import { requireRole, newId } from '../auth.js';
import { config } from '../config.js';
import { ORDER_STATUS as S, COURIER_STATUS as C, TRANSITIONS, STATUS_ACTORS, canTransition, planById } from '../constants.js';

const now = () => new Date().toISOString();
const round2 = (n) => Math.round(n * 100) / 100;
const monthStart = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString(); };

// Couriers see customer phones only once the order is theirs.
const forViewer = (order, auth) => {
  if (auth.role === 'courier' && order.courierId !== auth.courierId) {
    return { ...order, customerPhone: null, customerPhoneAlt: null };
  }
  return order;
};

export async function merchantUsage(store, merchant) {
  const since = monthStart();
  const all = await store.list('orders', { merchantId: merchant.id });
  const plan = planById(merchant.subscription?.planId) || planById('STARTER');
  return { ordersThisMonth: all.filter((o) => o.createdAt >= since).length, monthlyOrderLimit: plan.monthlyOrderLimit, planId: plan.id };
}

export function orderRoutes(store) {
  const r = Router();
  r.use(requireRole('merchant', 'courier', 'admin'));

  async function loadOwned(req) {
    const order = await store.get('orders', req.params.id);
    if (!order) throw notFound('Order');
    const a = req.auth;
    if (a.role === 'merchant' && order.merchantId !== a.merchantId) throw notFound('Order');
    if (a.role === 'courier' && order.courierId !== a.courierId && order.status !== S.CREATED) throw notFound('Order');
    return order;
  }

  // GET /api/orders?status=&scope=available|mine&merchantId=&courierId=
  r.get('/', wrap(async (req, res) => {
    const { status, scope } = req.query;
    if (status && !S[status]) throw badRequest(`Unknown order status: ${status}`);
    const a = req.auth;
    let rows;
    if (a.role === 'merchant') {
      rows = await store.list('orders', { merchantId: a.merchantId, status });
    } else if (a.role === 'courier') {
      if (scope === 'mine') rows = await store.list('orders', { courierId: a.courierId, status });
      else {
        // Available jobs. Merchants who accepted the return policy get priority (team decision).
        rows = await store.list('orders', { status: S.CREATED });
        const merchants = await store.list('merchants');
        const priority = new Set(merchants.filter((m) => m.returnPolicyAccepted).map((m) => m.id));
        rows = rows.map((o) => ({ ...o, priority: priority.has(o.merchantId) }))
          .sort((x, y) => Number(y.priority) - Number(x.priority) || x.createdAt.localeCompare(y.createdAt));
      }
    } else {
      rows = await store.list('orders', { status, merchantId: req.query.merchantId, courierId: req.query.courierId });
    }
    res.json(rows.map((o) => forViewer(o, a)));
  }));

  r.get('/:id', wrap(async (req, res) => {
    res.json(forViewer(await loadOwned(req), req.auth));
  }));

  r.post('/', requireRole('merchant', 'admin'), wrap(async (req, res) => {
    const b = check(req.body, {
      merchantId: { type: 'string' },
      customerName: { type: 'string', required: true, max: 80 },
      customerPhone: { type: 'phone', required: true },
      customerPhoneAlt: { type: 'phone', required: true },
      address: { type: 'string', required: true, max: 200 },
      location: { type: 'location' },
      amount: { type: 'number', required: true, min: 0 },
      deliveryFee: { type: 'number', min: 0, default: config.defaultDeliveryFee },
      notes: { type: 'string', max: 300, default: '' },
    });
    if (b.customerPhone === b.customerPhoneAlt) throw badRequest('Some fields are invalid', { customerPhoneAlt: 'must be different from customerPhone' });
    const merchantId = req.auth.role === 'merchant' ? req.auth.merchantId : b.merchantId;
    const merchant = merchantId && await store.get('merchants', merchantId);
    if (!merchant) throw badRequest('Some fields are invalid', { merchantId: 'unknown merchant' });

    const sub = merchant.subscription || {};
    if (sub.status === 'CANCELLED' || (sub.status === 'TRIAL' && sub.renewsAt < now())) {
      throw planLimit('Your subscription is not active. Choose a plan to keep creating orders.', { planId: sub.planId, status: sub.status });
    }
    const usage = await merchantUsage(store, merchant);
    if (usage.monthlyOrderLimit !== null && usage.ordersThisMonth >= usage.monthlyOrderLimit) {
      throw planLimit(`Your ${usage.planId} plan allows ${usage.monthlyOrderLimit} orders a month. Upgrade to continue.`, usage);
    }

    const t = now();
    const order = {
      id: newId('ord'), merchantId, customerName: b.customerName, customerPhone: b.customerPhone, customerPhoneAlt: b.customerPhoneAlt,
      address: b.address, location: b.location || null, amount: b.amount, deliveryFee: b.deliveryFee, notes: b.notes,
      status: S.CREATED, courierId: null, fees: null, rated: false, returnReason: null,
      history: [{ status: S.CREATED, at: t, by: req.auth.role, note: 'Order created' }], createdAt: t, updatedAt: t,
    };
    await store.insert('orders', order);
    res.status(201).json({ ...order, trackingPath: `/track/${order.id}` });
  }));

  r.patch('/:id/assign', requireRole('courier', 'admin'), wrap(async (req, res) => {
    const order = await loadOwned(req);
    const courierId = req.auth.role === 'courier' ? req.auth.courierId : req.body?.courierId;
    if (!courierId) throw badRequest('Some fields are invalid', { courierId: 'is required' });
    if (order.status !== S.CREATED) throw conflict(`Only CREATED orders can be assigned (current: ${order.status})`);
    const courier = await store.get('couriers', courierId);
    if (!courier) throw badRequest('Some fields are invalid', { courierId: 'unknown courier' });
    if (courier.status !== C.AVAILABLE) throw conflict(`Courier is ${courier.status}, not AVAILABLE`, null, 'COURIER_UNAVAILABLE');
    const t = now();
    await store.update('couriers', courierId, { status: C.BUSY, updatedAt: t });
    const updated = await store.update('orders', order.id, {
      status: S.ASSIGNED, courierId, updatedAt: t,
      history: [...order.history, { status: S.ASSIGNED, at: t, by: req.auth.role, note: `Assigned to ${courier.name}` }],
    });
    res.json(updated);
  }));

  r.patch('/:id/status', wrap(async (req, res) => {
    const b = check(req.body, {
      status: { type: 'enum', required: true, values: Object.keys(S) },
      note: { type: 'string', max: 300, default: '' },
    });
    const a = req.auth;
    const order = await loadOwned(req);
    if (b.status === S.ASSIGNED) throw conflict('Use PATCH /api/orders/:id/assign to assign a courier');
    if (!(STATUS_ACTORS[b.status] || []).includes(a.role)) throw forbidden(`A ${a.role} cannot set ${b.status}`);
    if (a.role === 'courier' && order.courierId !== a.courierId) throw forbidden('This order is not assigned to you');
    if (!canTransition(order.status, b.status)) throw conflict(`Cannot move from ${order.status} to ${b.status}`, { allowed: TRANSITIONS[order.status] });
    if (b.status === S.RETURNED && !b.note) throw badRequest('Some fields are invalid', { note: 'a reason is required for a return' });

    const t = now();
    const patch = { status: b.status, updatedAt: t, history: [...order.history, { status: b.status, at: t, by: a.role, note: b.note }] };
    const courier = order.courierId ? await store.get('couriers', order.courierId) : null;

    if (b.status === S.DELIVERED && courier) {
      // Fees: merchant commission by plan, platform fee from the courier unless they hold a free-order credit.
      const merchant = await store.get('merchants', order.merchantId);
      const plan = planById(merchant?.subscription?.planId) || planById('STARTER');
      const waived = (courier.feeCredits || 0) > 0;
      const courierFee = waived ? 0 : config.platformFee;
      patch.fees = {
        currency: config.currency, deliveryFee: order.deliveryFee ?? config.defaultDeliveryFee,
        merchantCommission: round2((order.amount * plan.commissionPct) / 100), commissionPct: plan.commissionPct,
        courierPlatformFee: courierFee, courierFeeWaived: waived,
      };
      await store.update('couriers', courier.id, {
        status: C.AVAILABLE, feeCredits: waived ? courier.feeCredits - 1 : courier.feeCredits || 0,
        earningsFeesPaid: round2((courier.earningsFeesPaid || 0) + courierFee), updatedAt: t,
      });
    } else if (b.status === S.RETURNED && courier) {
      // Team rule: the platform covers the courier's loss with fee-free orders.
      patch.returnReason = b.note;
      await store.update('couriers', courier.id, {
        status: C.AVAILABLE, feeCredits: (courier.feeCredits || 0) + config.returnCompensationCredits, updatedAt: t,
      });
    } else if ((b.status === S.CANCELLED || b.status === S.CREATED) && courier) {
      await store.update('couriers', courier.id, { status: C.AVAILABLE, updatedAt: t });
      if (b.status === S.CREATED) patch.courierId = null;
    }
    res.json(await store.update('orders', order.id, patch));
  }));

  return r;
}
