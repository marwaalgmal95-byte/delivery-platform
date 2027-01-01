// Couriers, merchants (tenants) and SaaS subscriptions.
import { Router } from 'express';
import { wrap, badRequest, conflict, notFound } from '../errors.js';
import { check } from '../validate.js';
import { requireRole } from '../auth.js';
import { COURIER_STATUS, PLANS, planById } from '../constants.js';
import { merchantUsage } from './orders.js';
import { merchantStanding } from '../standing.js';
import { config } from '../config.js';
import { GOVERNORATE_IDS } from '../governorates.js';
import { courierCash, merchantBalance, settleCourier } from '../ledger.js';

const now = () => new Date().toISOString();

export function courierRoutes(store) {
  const r = Router();
  r.get('/', requireRole('admin'), wrap(async (req, res) => {
    const { status, governorate } = req.query;
    if (governorate && !GOVERNORATE_IDS.includes(governorate)) throw badRequest(`Unknown governorate: ${governorate}`);
    if (status && !COURIER_STATUS[status]) throw badRequest(`Unknown courier status: ${status}`);
    res.json(await store.list('couriers', { status, governorate }));
  }));
  r.get('/me', requireRole('courier'), wrap(async (req, res) => {
    const c = await store.get('couriers', req.auth.courierId);
    if (!c) throw notFound('Courier');
    res.json({ ...c, cashOnHand: await courierCash(store, c.id), maxCashOnHand: config.maxCashOnHand });
  }));
  r.patch('/me/location', requireRole('courier'), wrap(async (req, res) => {
    const b = check(req.body, { location: { type: 'location', required: true } });
    res.json(await store.update('couriers', req.auth.courierId, { location: b.location, locationUpdatedAt: now(), updatedAt: now() }));
  }));
  r.patch('/me/status', requireRole('courier'), wrap(async (req, res) => {
    const b = check(req.body, { status: { type: 'enum', required: true, values: ['AVAILABLE', 'OFFLINE'] } });
    const c = await store.get('couriers', req.auth.courierId);
    if (c.status === 'BUSY') throw badRequest('Finish your current order first');
    res.json(await store.update('couriers', req.auth.courierId, { status: b.status, updatedAt: now() }));
  }));
  r.get('/:id/ratings', requireRole('courier', 'admin'), wrap(async (req, res) => {
    if (req.auth.role === 'courier' && req.params.id !== req.auth.courierId) throw notFound('Courier');
    res.json(await store.list('ratings', { courierId: req.params.id }, { sortBy: 'createdAt' }));
  }));
  // The courier hands over cash. A shortage or surplus is recorded, never hidden.
  r.post('/:id/settlements', requireRole('admin'), wrap(async (req, res) => {
    const b = check(req.body, { receivedAmount: { type: 'number', required: true, min: 0 }, note: { type: 'string', max: 300, default: '' } });
    if (!(await store.get('couriers', req.params.id))) throw notFound('Courier');
    res.status(201).json(await settleCourier(store, req.params.id, b.receivedAmount, b.note, req.auth.userId));
  }));
  r.get('/:id', requireRole('admin'), wrap(async (req, res) => {
    const c = await store.get('couriers', req.params.id);
    if (!c) throw notFound('Courier');
    res.json(c);
  }));
  return r;
}

export function merchantRoutes(store) {
  const r = Router();
  r.get('/', requireRole('admin'), wrap(async (_req, res) => {
    const ms = await store.list('merchants', {}, { sortBy: 'createdAt' });
    res.json(await Promise.all(ms.map(async (m) => ({ ...m, usage: await merchantUsage(store, m) }))));
  }));
  r.get('/me', requireRole('merchant'), wrap(async (req, res) => {
    const m = await store.get('merchants', req.auth.merchantId);
    if (!m) throw notFound('Merchant');
    res.json({ ...m, usage: await merchantUsage(store, m), plan: planById(m.subscription?.planId), standing: await merchantStanding(store, m.id) });
  }));
  r.get('/me/balance', requireRole('merchant'), wrap(async (req, res) => {
    res.json({ currency: config.currency, ...(await merchantBalance(store, req.auth.merchantId)) });
  }));
  // Customer complaints operations have reviewed. Only the ones that were the merchant's fault count against the rating.
  // rating = 5 × (1 − merchant-fault complaints ÷ delivered orders). No names or phones: the merchant sees the outcome only.
  r.get('/me/feedback', requireRole('merchant'), wrap(async (req, res) => {
    const orders = await store.list('orders', { merchantId: req.auth.merchantId });
    const ids = new Set(orders.map((o) => o.id));
    const items = (await store.list('complaints', { status: 'RESOLVED' }))
      .filter((c) => c.fromRole === 'customer' && c.fault && ids.has(c.orderId))
      .map(({ id, orderId, category, message, fault, resolution, createdAt, updatedAt }) => ({ id, orderId, category, message, fault, affectsRating: fault === 'merchant', resolution, createdAt, updatedAt }));
    const delivered = orders.filter((o) => o.status === 'DELIVERED').length;
    const against = items.filter((c) => c.affectsRating).length;
    res.json({ rating: delivered ? Math.max(0, Math.round(50 * (1 - against / delivered)) / 10) : null, delivered, against, items, standing: await merchantStanding(store, req.auth.merchantId) });
  }));
  // Operations: merchants who lost points, lowest first, and lifting a suspension or closure.
  r.get('/standings', requireRole('admin'), wrap(async (_req, res) => {
    const rows = await Promise.all((await store.list('merchants')).map(async (m) => ({ id: m.id, name: m.name, governorate: m.governorate, standing: await merchantStanding(store, m.id) })));
    res.json(rows.filter((x) => x.standing.points < x.standing.max).sort((a, b) => a.standing.points - b.standing.points));
  }));
  r.post('/:id/reinstate', requireRole('admin'), wrap(async (req, res) => {
    const { note } = check(req.body, { note: { type: 'string', required: true, max: 300 } });
    const m = await store.get('merchants', req.params.id);
    if (!m) throw notFound('Merchant');
    if (!['SUSPENDED', 'PROBATION', 'BANNED'].includes((await merchantStanding(store, m.id)).level)) throw conflict('This account is not suspended or closed', null, 'NOT_SUSPENDED');
    await store.update('merchants', m.id, { standingResets: [...(m.standingResets || []), { at: now(), by: req.auth.userId, note }], updatedAt: now() });
    res.json({ id: m.id, name: m.name, standing: await merchantStanding(store, m.id) });
  }));
  r.patch('/me', requireRole('merchant'), wrap(async (req, res) => {
    const b = check(req.body, {
      name: { type: 'string', max: 80 }, phone: { type: 'phone' }, address: { type: 'string', max: 160 },
      location: { type: 'location' }, returnPolicyAccepted: { type: 'boolean' },
    });
    res.json(await store.update('merchants', req.auth.merchantId, { ...b, updatedAt: now() }));
  }));
  // Simulated checkout: switching plan activates it for 30 days. No real payment.
  r.post('/me/subscription', requireRole('merchant'), wrap(async (req, res) => {
    const b = check(req.body, {
      planId: { type: 'enum', required: true, values: PLANS.map((p) => p.id) },
      dedicatedCouriers: { type: 'int', min: 1, max: 50 },
    });
    if (b.planId === 'FLEET' && !b.dedicatedCouriers) throw badRequest('Some fields are invalid', { dedicatedCouriers: 'is required for the Fleet plan' });
    const plan = planById(b.planId);
    const t = now();
    const subscription = {
      planId: plan.id, status: 'ACTIVE', startedAt: t, renewsAt: new Date(Date.now() + 30 * 86400000).toISOString(),
      dedicatedCouriers: plan.id === 'FLEET' ? b.dedicatedCouriers : 0,
      monthlyPrice: plan.id === 'FLEET' ? plan.price * b.dedicatedCouriers : plan.price,
    };
    res.json(await store.update('merchants', req.auth.merchantId, { subscription, updatedAt: t }));
  }));
  r.post('/me/subscription/cancel', requireRole('merchant'), wrap(async (req, res) => {
    const m = await store.get('merchants', req.auth.merchantId);
    res.json(await store.update('merchants', m.id, { subscription: { ...m.subscription, status: 'CANCELLED' }, updatedAt: now() }));
  }));
  return r;
}

export function planRoutes() {
  const r = Router();
  r.get('/', (_req, res) => res.json(PLANS));
  return r;
}
