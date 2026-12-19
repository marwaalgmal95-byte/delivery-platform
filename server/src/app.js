import express from 'express';
import cors from 'cors';
import { randomBytes } from 'node:crypto';
import { ORDER_STATUS as S, COURIER_STATUS as C, TRANSITIONS, canTransition } from './constants.js';
import { ApiError, notFound, badRequest, conflict } from './errors.js';

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const now = () => new Date().toISOString();
const newOrderId = () => `ord-${Date.now().toString(36)}${randomBytes(2).toString('hex')}`;

function validateLocation(loc, field = 'location') {
  if (loc === undefined || loc === null) return null;
  const { lat, lng } = loc;
  if (typeof lat !== 'number' || typeof lng !== 'number' || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw badRequest(`${field} must be { lat: number, lng: number }`);
  }
  return { lat, lng };
}

export function createApp(store) {
  const app = express();
  app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') || true }));
  app.use(express.json());

  // ---------- Health & stats ----------
  app.get('/api/health', (_req, res) => res.json({ ok: true, store: store.kind, time: now() }));

  app.get('/api/stats', wrap(async (_req, res) => {
    const [orders, couriers] = await Promise.all([store.listOrders(), store.listCouriers()]);
    const byStatus = Object.fromEntries(Object.values(S).map((s) => [s, 0]));
    orders.forEach((o) => { byStatus[o.status] += 1; });
    const couriersByStatus = Object.fromEntries(Object.values(C).map((s) => [s, 0]));
    couriers.forEach((c) => { couriersByStatus[c.status] += 1; });
    res.json({ totalOrders: orders.length, ordersByStatus: byStatus, couriersByStatus });
  }));

  app.get('/api/meta/statuses', (_req, res) => res.json({ orderStatuses: Object.values(S), transitions: TRANSITIONS, courierStatuses: Object.values(C) }));

  // ---------- Merchants ----------
  app.get('/api/merchants', wrap(async (_req, res) => res.json(await store.listMerchants())));

  // ---------- Couriers ----------
  app.get('/api/couriers', wrap(async (req, res) => {
    const { status } = req.query;
    if (status && !Object.values(C).includes(status)) throw badRequest(`Unknown courier status: ${status}`);
    res.json(await store.listCouriers({ status }));
  }));

  app.get('/api/couriers/:id', wrap(async (req, res) => {
    const c = await store.getCourier(req.params.id);
    if (!c) throw notFound('Courier');
    res.json(c);
  }));

  app.patch('/api/couriers/:id/location', wrap(async (req, res) => {
    const location = validateLocation(req.body?.location);
    if (!location) throw badRequest('location is required');
    const c = await store.updateCourier(req.params.id, { location, updatedAt: now() });
    if (!c) throw notFound('Courier');
    res.json(c);
  }));

  app.patch('/api/couriers/:id/status', wrap(async (req, res) => {
    const { status } = req.body || {};
    if (!Object.values(C).includes(status)) throw badRequest(`status must be one of ${Object.values(C).join(', ')}`);
    const c = await store.updateCourier(req.params.id, { status, updatedAt: now() });
    if (!c) throw notFound('Courier');
    res.json(c);
  }));

  // ---------- Orders ----------
  app.get('/api/orders', wrap(async (req, res) => {
    const { status, merchantId, courierId } = req.query;
    if (status && !Object.values(S).includes(status)) throw badRequest(`Unknown order status: ${status}`);
    res.json(await store.listOrders({ status, merchantId, courierId }));
  }));

  app.get('/api/orders/:id', wrap(async (req, res) => {
    const o = await store.getOrder(req.params.id);
    if (!o) throw notFound('Order');
    res.json(o);
  }));

  app.post('/api/orders', wrap(async (req, res) => {
    const b = req.body || {};
    const errors = [];
    for (const f of ['merchantId', 'customerName', 'customerPhone', 'address']) {
      if (typeof b[f] !== 'string' || !b[f].trim()) errors.push(`${f} is required`);
    }
    if (typeof b.amount !== 'number' || !(b.amount >= 0)) errors.push('amount must be a number >= 0');
    if (errors.length) throw badRequest('Invalid order', errors);
    if (!(await store.getMerchant(b.merchantId))) throw badRequest(`Unknown merchantId: ${b.merchantId}`);

    const t = now();
    const order = {
      id: newOrderId(),
      merchantId: b.merchantId,
      customerName: b.customerName.trim(),
      customerPhone: b.customerPhone.trim(),
      address: b.address.trim(),
      location: validateLocation(b.location),
      amount: b.amount,
      notes: typeof b.notes === 'string' ? b.notes : '',
      status: S.CREATED,
      courierId: null,
      history: [{ status: S.CREATED, at: t, note: 'Order created' }],
      createdAt: t,
      updatedAt: t,
    };
    res.status(201).json(await store.createOrder(order));
  }));

  app.patch('/api/orders/:id/assign', wrap(async (req, res) => {
    const { courierId } = req.body || {};
    if (!courierId) throw badRequest('courierId is required');
    const order = await store.getOrder(req.params.id);
    if (!order) throw notFound('Order');
    if (order.status !== S.CREATED) throw conflict(`Only CREATED orders can be assigned (current: ${order.status})`);
    const courier = await store.getCourier(courierId);
    if (!courier) throw badRequest(`Unknown courierId: ${courierId}`);
    if (courier.status !== C.AVAILABLE) throw conflict(`Courier is ${courier.status}, not AVAILABLE`);

    const t = now();
    await store.updateCourier(courierId, { status: C.BUSY, updatedAt: t });
    const updated = await store.updateOrder(order.id, {
      status: S.ASSIGNED, courierId, updatedAt: t,
      history: [...order.history, { status: S.ASSIGNED, at: t, note: `Assigned to ${courier.name}` }],
    });
    res.json(updated);
  }));

  app.patch('/api/orders/:id/status', wrap(async (req, res) => {
    const { status, note } = req.body || {};
    if (!Object.values(S).includes(status)) throw badRequest(`status must be one of ${Object.values(S).join(', ')}`);
    const order = await store.getOrder(req.params.id);
    if (!order) throw notFound('Order');
    if (status === S.ASSIGNED) throw conflict('Use PATCH /api/orders/:id/assign to assign a courier');
    if (!canTransition(order.status, status)) {
      throw conflict(`Cannot move from ${order.status} to ${status}`, { allowed: TRANSITIONS[order.status] });
    }

    const t = now();
    const patch = {
      status, updatedAt: t,
      history: [...order.history, { status, at: t, note: typeof note === 'string' ? note : '' }],
    };
    // Releasing / finishing an order frees the courier.
    if ([S.DELIVERED, S.CANCELLED, S.CREATED].includes(status) && order.courierId) {
      await store.updateCourier(order.courierId, { status: C.AVAILABLE, updatedAt: t });
      if (status === S.CREATED) patch.courierId = null;
    }
    res.json(await store.updateOrder(order.id, patch));
  }));

  // ---------- Errors ----------
  app.use((req, _res, next) => next(new ApiError(404, 'NOT_FOUND', `Route ${req.method} ${req.path} not found`)));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof ApiError) {
      return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    }
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { code: 'BAD_JSON', message: 'Request body is not valid JSON' } });
    }
    console.error(err);
    res.status(500).json({ error: { code: 'INTERNAL', message: 'Unexpected server error' } });
  });

  return app;
}
