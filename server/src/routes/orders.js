import { Router } from 'express';
import { ApiError, wrap, badRequest, forbidden, notFound, conflict, planLimit } from '../errors.js';
import { check } from '../validate.js';
import { requireRole, newId } from '../auth.js';
import { config } from '../config.js';
import { GOVERNORATE_IDS } from '../governorates.js';
import { postOrder, courierCash } from '../ledger.js';
import { rankCouriers, assignOrder, autoDispatch, quoteDelivery } from '../dispatch.js';
import { readItems, takeStock, returnStock } from './products.js';
import { newTrackingToken, deliveryCode } from '../tracking.js';
import { merchantStanding } from '../standing.js';
import { ORDER_STATUS as S, COURIER_STATUS as C, TRANSITIONS, STATUS_ACTORS, canTransition, planById, RETURN_FAULTS, PAYMENT_METHODS } from '../constants.js';

const now = () => new Date().toISOString();
const round2 = (n) => Math.round(n * 100) / 100;
const monthStart = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString(); };

// Couriers see customer phones only once the order is theirs.
// They never see the tracking link: it carries the customer's delivery code.
const forViewer = (order, auth) => {
  if (auth.role === 'courier') {
    const { trackingToken, trackingExpiresAt, ...o } = order;
    return order.courierId === auth.courierId ? o : { ...o, customerPhone: null, customerPhoneAlt: null };
  }
  return { ...order, trackingPath: `/track/${order.trackingToken || order.id}` };
};

// Where the courier collects the order.
const pickupFrom = (m) => (m ? { name: m.name, address: m.address || '', location: m.location || null } : null);

export async function merchantUsage(store, merchant) {
  const since = monthStart();
  const all = await store.list('orders', { merchantId: merchant.id });
  const plan = planById(merchant.subscription?.planId) || planById('STARTER');
  return { ordersThisMonth: all.filter((o) => o.createdAt >= since && !(o.status === 'RETURNED' && o.returnFault === 'courier')).length, monthlyOrderLimit: plan.monthlyOrderLimit, planId: plan.id };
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
    const { status, scope, governorate } = req.query;
    if (governorate && !GOVERNORATE_IDS.includes(governorate)) throw badRequest(`Unknown governorate: ${governorate}`);
    if (status && !S[status]) throw badRequest(`Unknown order status: ${status}`);
    const a = req.auth;
    let rows;
    let shops = null;
    if (a.role === 'merchant') {
      rows = await store.list('orders', { merchantId: a.merchantId, status });
    } else if (a.role === 'courier') {
      if (scope === 'mine') rows = await store.list('orders', { courierId: a.courierId, status });
      else {
        // Available jobs. Merchants who accepted the return policy get priority (team decision).
        const me = await store.get('couriers', a.courierId);
        rows = await store.list('orders', { status: S.CREATED, governorate: me.governorate });
        shops = await store.list('merchants');
        const priority = new Set(shops.filter((m) => m.returnPolicyAccepted).map((m) => m.id));
        rows = rows.map((o) => ({ ...o, priority: priority.has(o.merchantId) }))
          .sort((x, y) => Number(y.priority) - Number(x.priority) || x.createdAt.localeCompare(y.createdAt));
      }
    } else {
      rows = await store.list('orders', { status, governorate, merchantId: req.query.merchantId, courierId: req.query.courierId });
    }
    if (a.role !== 'courier') return res.json(rows.map((o) => forViewer(o, a)));
    const byId = new Map((shops || await store.list('merchants')).map((m) => [m.id, m]));
    res.json(rows.map((o) => ({ ...forViewer(o, a), pickup: pickupFrom(byId.get(o.merchantId)) })));
  }));

  // Delivery fee for a point on the map, shown read-only before the merchant sends the order.
  r.post('/quote', requireRole('merchant'), wrap(async (req, res) => {
    const { location } = check(req.body, { location: { type: 'location', required: true } });
    res.json({ currency: config.currency, ...quoteDelivery(await store.get('merchants', req.auth.merchantId), location) });
  }));

  r.get('/:id', wrap(async (req, res) => {
    const order = await loadOwned(req);
    const seen = forViewer(order, req.auth);
    res.json(req.auth.role === 'courier' ? { ...seen, pickup: pickupFrom(await store.get('merchants', order.merchantId)) } : seen);
  }));

  r.post('/', requireRole('merchant', 'admin'), wrap(async (req, res) => {
    const b = check(req.body, {
      merchantId: { type: 'string' },
      customerName: { type: 'string', required: true, max: 80 },
      customerPhone: { type: 'phone', required: true },
      customerPhoneAlt: { type: 'phone', required: true },
      address: { type: 'string', required: true, max: 200 },
      location: { type: 'location' },
      amount: { type: 'number', required: !req.body?.items, min: 0 }, // ignored when items are sent
      deliveryFee: { type: 'number', min: 0 },
      notes: { type: 'string', max: 300, default: '' },
      paymentMethod: { type: 'enum', values: PAYMENT_METHODS, default: 'CASH' },
    });
    if (b.customerPhone === b.customerPhoneAlt) throw badRequest('Some fields are invalid', { customerPhoneAlt: 'must be different from customerPhone' });
    const merchantId = req.auth.role === 'merchant' ? req.auth.merchantId : b.merchantId;
    const merchant = merchantId && await store.get('merchants', merchantId);
    if (!merchant) throw badRequest('Some fields are invalid', { merchantId: 'unknown merchant' });

    const sub = merchant.subscription || {};
    if (sub.status === 'CANCELLED' || (sub.status === 'TRIAL' && sub.renewsAt < now())) {
      throw planLimit('Your subscription is not active. Choose a plan to keep creating orders.', { planId: sub.planId, status: sub.status });
    }
    const standing = await merchantStanding(store, merchantId);
    if (standing.level === 'BANNED') throw new ApiError(403, 'ACCOUNT_BANNED', 'This account is closed after repeated complaints.', { points: standing.points, bannedAt: standing.bannedAt });
    if (standing.level === 'SUSPENDED') throw new ApiError(403, 'ACCOUNT_SUSPENDED', 'This account is suspended for 3 days after complaints.', { points: standing.points, suspendedUntil: standing.suspendedUntil });
    const usage = await merchantUsage(store, merchant);
    if (usage.monthlyOrderLimit !== null && usage.ordersThisMonth >= usage.monthlyOrderLimit) {
      throw planLimit(`Your ${usage.planId} plan allows ${usage.monthlyOrderLimit} orders a month. Upgrade to continue.`, usage);
    }

    const items = req.body.items ? await readItems(store, merchantId, req.body.items) : null;
    // The server sets the fee. Only operations can override it.
    const deliveryFee = req.auth.role === 'admin' && b.deliveryFee !== undefined ? round2(b.deliveryFee) : quoteDelivery(merchant, b.location).deliveryFee;
    const t = now();
    const amount = items ? items.amount : round2(b.amount);
    const order = {
      id: newId('ord'), merchantId, governorate: merchant.governorate, customerName: b.customerName, customerPhone: b.customerPhone, customerPhoneAlt: b.customerPhoneAlt,
      address: b.address, location: b.location || null, amount, items: items ? items.lines : [], deliveryFee, notes: b.notes,
      // What the courier takes from the customer at the door: nothing when the customer paid by card.
      paymentMethod: b.paymentMethod, collectOnDelivery: b.paymentMethod === 'CARD' ? 0 : round2(amount + deliveryFee), paidAt: b.paymentMethod === 'CARD' ? t : null,
      status: S.CREATED, courierId: null, fees: null, rated: false, returnReason: null, version: 0,
      trackingToken: newTrackingToken(), trackingExpiresAt: new Date(Date.now() + config.trackingDays * 86400000).toISOString(),
      dispatch: { attempts: 0, rejectedBy: [], escalatedAt: null },
      history: [{ status: S.CREATED, at: t, by: req.auth.role, note: 'Order created' }], createdAt: t, updatedAt: t,
    };
    if (items) await takeStock(store, items.lines);
    try { await store.insert('orders', order); } catch (e) { if (items) await returnStock(store, items.lines); throw e; }
    res.status(201).json(forViewer(order, req.auth));
  }));

  r.patch('/:id/assign', requireRole('courier', 'admin'), wrap(async (req, res) => {
    const order = await loadOwned(req);
    const courierId = req.auth.role === 'courier' ? req.auth.courierId : req.body?.courierId;
    if (!courierId) throw badRequest('Some fields are invalid', { courierId: 'is required' });
    if (order.status !== S.CREATED) throw conflict(`Only CREATED orders can be assigned (current: ${order.status})`);
    const courier = await store.get('couriers', courierId);
    if (!courier) throw badRequest('Some fields are invalid', { courierId: 'unknown courier' });
    if (courier.status !== C.AVAILABLE) throw conflict(`Courier is ${courier.status}, not AVAILABLE`, null, 'COURIER_UNAVAILABLE');
    if (courier.governorate !== order.governorate) throw conflict('This order is in another governorate', null, 'OTHER_GOVERNORATE');
    // A courier already carrying a vehicle job cannot take a delivery order (the other direction is in public.js).
    const onVehicleJob = (await store.list('vehicle_requests', { courierId, status: 'ASSIGNED' })).length > 0;
    if (onVehicleJob) throw conflict('This courier is on a vehicle job. Finish it first.', null, 'COURIER_ON_VEHICLE_JOB');
    // A card order adds no cash, so a courier at the cash limit can still take it.
    const cash = order.paymentMethod === 'CARD' ? 0 : await courierCash(store, courierId);
    if (cash >= config.maxCashOnHand) {
      throw conflict('Cash limit reached. Settle with operations before taking new orders.', { cashOnHand: cash, maxCashOnHand: config.maxCashOnHand }, 'CASH_LIMIT_REACHED');
    }
    res.json(forViewer(await assignOrder(store, order, courier, req.auth.role), req.auth));
  }));

  // Who would automatic dispatch pick, and why were the others left out?
  r.get('/:id/candidates', requireRole('admin'), wrap(async (req, res) => {
    res.json(await rankCouriers(store, await loadOwned(req)));
  }));

  // Automatic dispatch: nearest eligible courier. No courier or too many attempts → escalated to operations.
  r.post('/:id/dispatch', requireRole('merchant', 'admin'), wrap(async (req, res) => {
    const order = await loadOwned(req);
    if (order.status !== S.CREATED) throw conflict(`Only CREATED orders can be dispatched (current: ${order.status})`);
    const { order: done, excluded } = await autoDispatch(store, order);
    if (!done) throw conflict('No courier could be assigned. The order was escalated to operations.', { attempts: order.dispatch?.attempts || 0, excluded }, 'DISPATCH_ESCALATED');
    res.json(forViewer(done, req.auth));
  }));

  // The courier says yes to an automatically dispatched order before `dispatch.respondBy`.
  r.patch('/:id/confirm', requireRole('courier'), wrap(async (req, res) => {
    const order = await loadOwned(req);
    if (order.status !== S.ASSIGNED || order.courierId !== req.auth.courierId) throw conflict('This order is no longer waiting for you', null, 'OFFER_EXPIRED');
    const done = await store.updateWhere('orders', order.id, { status: S.ASSIGNED, courierId: order.courierId, version: order.version }, {
      dispatch: { ...order.dispatch, respondBy: null }, version: (order.version || 0) + 1, updatedAt: now(),
    });
    if (!done) throw conflict('This order is no longer waiting for you', null, 'OFFER_EXPIRED');
    res.json(forViewer(done, req.auth));
  }));

  r.patch('/:id/return-fault', requireRole('admin'), wrap(async (req, res) => {
    const { fault } = check(req.body, { fault: { type: 'enum', required: true, values: RETURN_FAULTS } });
    const order = await loadOwned(req);
    if (order.status !== S.RETURNED) throw conflict('Only returned orders have a return reason to decide');
    res.json(forViewer(await store.update('orders', order.id, { returnFault: fault, updatedAt: now() }), req.auth));
  }));

  r.patch('/:id/status', wrap(async (req, res) => {
    const b = check(req.body, {
      status: { type: 'enum', required: true, values: Object.keys(S) },
      note: { type: 'string', max: 300, default: '' },
      code: { type: 'string', max: 4 },
    });
    const a = req.auth;
    const order = await loadOwned(req);
    if (b.status === S.ASSIGNED) throw conflict('Use PATCH /api/orders/:id/assign to assign a courier');
    if (!(STATUS_ACTORS[b.status] || []).includes(a.role)) throw forbidden(`A ${a.role} cannot set ${b.status}`);
    if (a.role === 'courier' && order.courierId !== a.courierId) throw forbidden('This order is not assigned to you');
    if (!canTransition(order.status, b.status)) throw conflict(`Cannot move from ${order.status} to ${b.status}`, { allowed: TRANSITIONS[order.status] });
    if (b.status === S.RETURNED && !b.note) throw badRequest('Some fields are invalid', { note: 'a reason is required for a return' });

    if (config.requireDeliveryCode && b.status === S.DELIVERED && a.role === 'courier') await checkDeliveryCode(order, b.code);

    const t = now();
    const patch = { status: b.status, updatedAt: t, history: [...order.history, { status: b.status, at: t, by: a.role, note: b.note }] };
    const courier = order.courierId ? await store.get('couriers', order.courierId) : null;
    let courierPatch = null;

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
      courierPatch = {
        status: C.AVAILABLE, feeCredits: waived ? courier.feeCredits - 1 : courier.feeCredits || 0,
        earningsFeesPaid: round2((courier.earningsFeesPaid || 0) + courierFee), updatedAt: t,
      };
    } else if (b.status === S.RETURNED && courier) {
      // Team rule: the platform covers the courier's loss with fee-free orders.
      patch.returnReason = b.note;
      patch.returnFee = config.returnFee;
      patch.returnFault = null; // operations decide with PATCH /:id/return-fault
      courierPatch = { status: C.AVAILABLE, feeCredits: (courier.feeCredits || 0) + config.returnCompensationCredits, updatedAt: t };
    } else if ((b.status === S.CANCELLED || b.status === S.CREATED) && courier) {
      courierPatch = { status: C.AVAILABLE, updatedAt: t };
      if (b.status === S.CREATED) {
        patch.courierId = null;
        const d = order.dispatch || { attempts: 0, rejectedBy: [], escalatedAt: null };
        patch.dispatch = { ...d, respondBy: null, rejectedBy: [...new Set([...d.rejectedBy, courier.id])] }; // automatic dispatch skips them next time
      }
    }
    // The order moves first, and only if nobody changed it since we read it. A double tap stops here,
    // so credits and money are never counted twice.
    const updated = await store.updateWhere('orders', order.id, { status: order.status, version: order.version }, { ...patch, version: (order.version || 0) + 1 });
    if (!updated) throw conflict('This order was just changed. Refresh and try again.', null, 'ORDER_CHANGED');
    if (courierPatch) await store.update('couriers', courier.id, courierPatch);
    // Cancelled before pick-up: back on the shelf. A returned order may be spoiled, so the merchant adds it back by hand.
    if (b.status === S.CANCELLED) await returnStock(store, updated.items);
    await postOrder(store, updated);
    res.json(forViewer(updated, a));
  }));

  // Five wrong codes lock the order for the courier; operations can still close it.
  async function checkDeliveryCode(order, code) {
    const tries = order.codeAttempts || 0;
    if (tries >= 5) throw conflict('Too many wrong codes. Contact operations.', null, 'CODE_LOCKED');
    if (!code) throw badRequest('Some fields are invalid', { code: "ask the customer for the 4-digit code" });
    if (code === deliveryCode(order.id)) return;
    const counted = await store.updateWhere('orders', order.id, { version: order.version }, { codeAttempts: tries + 1, version: (order.version || 0) + 1 });
    if (!counted) throw conflict('This order was just changed. Refresh and try again.', null, 'ORDER_CHANGED');
    throw badRequest('Some fields are invalid', { code: `wrong code, ${4 - tries} tries left` });
  }

  return r;
}
