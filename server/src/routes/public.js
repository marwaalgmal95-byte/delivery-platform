// Features from the team's ideas: public tracking + rating, courier sign-up,
// on-demand vehicles (motorcycle / car / quarter truck) and complaints.
import { Router } from 'express';
import { wrap, badRequest, notFound, conflict, forbidden } from '../errors.js';
import { check } from '../validate.js';
import { requireRole, hashPassword, newId } from '../auth.js';
import { config } from '../config.js';
import { GOVERNORATE_IDS } from '../governorates.js';
import { findTracked, findTrackedVehicle, deliveryCode, newTrackingToken } from '../tracking.js';
import {
  VEHICLE_TYPES, VEHICLE_PRICING, APPLICATION_STATUS, VEHICLE_REQUEST_STATUS, COMPLAINT_STATUS, COMPLAINT_CATEGORIES, COMPLAINT_FAULTS,
} from '../constants.js';

const now = () => new Date().toISOString();
const round2 = (n) => Math.round(n * 100) / 100;

export function trackRoutes(store) {
  const r = Router();
  // The customer's own page for a vehicle job, opened with the link they got when they asked for it.
  // Same rule as orders: the secret token works, the request id does not, and no phone numbers are shown.
  r.get('/vehicle/:token', wrap(async (req, res) => {
    const v = await findTrackedVehicle(store, req.params.token);
    if (!v) throw notFound('Vehicle request');
    const c = v.courierId ? await store.get('couriers', v.courierId) : null;
    res.json({
      id: v.id, status: v.status, vehicleType: v.vehicleType, governorate: v.governorate,
      pickupAddress: v.pickupAddress, dropoffAddress: v.dropoffAddress,
      pickupLocation: v.pickupLocation || null, dropoffLocation: v.dropoffLocation || null,
      distanceKm: v.distanceKm, scheduledAt: v.scheduledAt, cargoDescription: v.cargoDescription, contactName: v.contactName,
      estimatedPrice: v.estimatedPrice, currency: v.currency,
      createdAt: v.createdAt, updatedAt: v.updatedAt, assignedAt: v.assignedAt || null, closedAt: v.closedAt || null,
      courier: c ? { name: c.name, vehicleType: c.vehicleType, ratingAvg: c.ratingAvg, location: c.location } : null,
    });
  }));
  // Customer view: no phone numbers, no fees.
  r.get('/:id', wrap(async (req, res) => {
    const o = await findTracked(store, req.params.id);
    if (!o) throw notFound('Order');
    const showCode = config.requireDeliveryCode && ['ASSIGNED', 'IN_DELIVERY', 'DELAYED'].includes(o.status);
    const [m, c] = await Promise.all([store.get('merchants', o.merchantId), o.courierId ? store.get('couriers', o.courierId) : null]);
    res.json({
      id: o.id, status: o.status, governorate: o.governorate, merchantName: m?.name || null, customerName: o.customerName, address: o.address, location: o.location,
      amount: o.amount, deliveryFee: o.deliveryFee, currency: config.currency, rated: !!o.rated,
      paymentMethod: o.paymentMethod || 'CASH', collectOnDelivery: o.collectOnDelivery ?? round2(o.amount + o.deliveryFee),
      deliveryCode: showCode ? deliveryCode(o.id) : null,
      courier: c ? { name: c.name, vehicleType: c.vehicleType, ratingAvg: c.ratingAvg, location: c.location } : null,
      history: o.history.map(({ status, at, note }) => ({ status, at, note })), createdAt: o.createdAt, updatedAt: o.updatedAt,
    });
  }));
  // Rating after delivery. The customer proves it's their order with one of the two phones.
  r.post('/:id/rating', wrap(async (req, res) => {
    const b = check(req.body, {
      phone: { type: 'phone', required: true }, stars: { type: 'int', required: true, min: 1, max: 5 }, comment: { type: 'string', max: 500, default: '' },
    });
    const o = await findTracked(store, req.params.id);
    if (!o || (b.phone !== o.customerPhone && b.phone !== o.customerPhoneAlt)) throw notFound('Order');
    if (o.status !== 'DELIVERED') throw conflict('You can rate after the order is delivered', null, 'NOT_DELIVERED');
    if (o.rated) throw conflict('This order is already rated', null, 'ALREADY_RATED');
    const t = now();
    const rating = { id: newId('rate'), orderId: o.id, courierId: o.courierId, merchantId: o.merchantId, stars: b.stars, comment: b.comment, createdAt: t, updatedAt: t };
    await store.insert('ratings', rating);
    const c = await store.get('couriers', o.courierId);
    const count = (c.ratingCount || 0) + 1;
    await store.update('couriers', c.id, { ratingCount: count, ratingAvg: round2(((c.ratingAvg || 0) * (count - 1) + b.stars) / count), updatedAt: t });
    await store.update('orders', o.id, { rated: true });
    res.status(201).json(rating);
  }));
  return r;
}

export function applicationRoutes(store) {
  const r = Router();
  // "Join as a courier" page.
  r.post('/', wrap(async (req, res) => {
    const b = check(req.body, {
      name: { type: 'string', required: true, max: 80 }, email: { type: 'email', required: true }, password: { type: 'password', required: true },
      phone: { type: 'phone', required: true }, phoneAlt: { type: 'phone' }, governorate: { type: 'enum', required: true, values: GOVERNORATE_IDS }, city: { type: 'string', max: 60, default: '' },
      vehicleType: { type: 'enum', required: true, values: VEHICLE_TYPES }, experienceYears: { type: 'int', min: 0, max: 50, default: 0 },
    });
    if (await store.findOne('users', { email: b.email }) || await store.findOne('courier_applications', { email: b.email, status: 'PENDING' })) {
      throw conflict('This email is already registered or has a pending application', null, 'EMAIL_TAKEN');
    }
    const t = now();
    const { password, ...rest } = b;
    const app = { id: newId('app'), ...rest, passwordHash: await hashPassword(password), status: 'PENDING', reviewNote: '', createdAt: t, updatedAt: t };
    await store.insert('courier_applications', app);
    const { passwordHash, ...safe } = app;
    res.status(201).json(safe);
  }));
  r.get('/', requireRole('admin'), wrap(async (req, res) => {
    const rows = await store.list('courier_applications', { status: req.query.status });
    res.json(rows.map(({ passwordHash, ...a }) => a));
  }));
  r.patch('/:id', requireRole('admin'), wrap(async (req, res) => {
    const b = check(req.body, { status: { type: 'enum', required: true, values: APPLICATION_STATUS.filter((s) => s !== 'PENDING') }, note: { type: 'string', max: 300, default: '' } });
    const app = await store.get('courier_applications', req.params.id);
    if (!app) throw notFound('Application');
    if (app.status !== 'PENDING') throw conflict(`Application is already ${app.status}`);
    const t = now();
    let courierId = null;
    if (b.status === 'APPROVED') {
      courierId = newId('c');
      await store.insert('couriers', {
        id: courierId, name: app.name, phone: app.phone, status: 'OFFLINE', governorate: app.governorate || 'CAIRO', vehicleType: app.vehicleType, location: null,
        feeCredits: 0, ratingAvg: null, ratingCount: 0, earningsFeesPaid: 0, createdAt: t, updatedAt: t,
      });
      await store.insert('users', { id: newId('u'), email: app.email, name: app.name, role: 'courier', courierId, passwordHash: app.passwordHash, createdAt: t });
    }
    const updated = await store.update('courier_applications', app.id, { status: b.status, reviewNote: b.note, courierId, updatedAt: t });
    const { passwordHash, ...safe } = updated;
    res.json(safe);
  }));
  return r;
}

export function vehicleRoutes(store) {
  const r = Router();
  const types = Object.keys(VEHICLE_PRICING);
  // The platform's share of the estimated price. Kept on the request, so an old job keeps the rate it was quoted with.
  const commissionOf = (price) => round2((Number(price) || 0) * config.vehicleCommissionPct / 100);
  r.get('/pricing', (_req, res) => res.json({ currency: config.currency, pricing: VEHICLE_PRICING, commissionPct: config.vehicleCommissionPct }));
  // "Request a vehicle" page: anyone (logged in or not).
  r.post('/', wrap(async (req, res) => {
    const b = check(req.body, {
      governorate: { type: 'enum', values: GOVERNORATE_IDS }, // of the pickup point
      vehicleType: { type: 'enum', required: true, values: types }, pickupAddress: { type: 'string', required: true, max: 200 },
      dropoffAddress: { type: 'string', required: true, max: 200 }, distanceKm: { type: 'number', required: true, min: 0.1, max: 2000 },
      scheduledAt: { type: 'date', required: true }, cargoDescription: { type: 'string', required: true, max: 300 },
      contactName: { type: 'string', required: true, max: 80 }, contactPhone: { type: 'phone', required: true },
      // Optional: the two points picked on the map, so the courier can see the route.
      pickupLocation: { type: 'location' }, dropoffLocation: { type: 'location' },
    });
    const p = VEHICLE_PRICING[b.vehicleType];
    const t = now();
    const estimatedPrice = round2(p.base + p.perKm * b.distanceKm);
    const commission = commissionOf(estimatedPrice);
    const reqDoc = {
      id: newId('veh'), ...b, estimatedPrice, commission, courierNet: round2(estimatedPrice - commission), currency: config.currency,
      merchantId: req.auth?.merchantId || null, courierId: null, status: 'OPEN',
      // The customer follows the job with this token; the request id never opens the page.
      trackingToken: newTrackingToken(), trackingExpiresAt: new Date(Date.now() + config.trackingDays * 86400000).toISOString(),
      createdAt: t, updatedAt: t,
    };
    await store.insert('vehicle_requests', reqDoc);
    res.status(201).json({ ...reqDoc, trackingPath: `/vehicle/track/${reqDoc.trackingToken}` });
  }));
  // Couriers get the customer's phone only once the job is theirs (same rule as orders).
  // They never get the tracking token: that link is the customer's page.
  const forCourier = (v, courierId) => {
    const { trackingToken, trackingExpiresAt, ...job } = v;
    return job.courierId === courierId ? job : { ...job, contactPhone: null };
  };
  r.get('/', requireRole('admin', 'courier'), wrap(async (req, res) => {
    if (req.auth.role === 'admin') return res.json(await store.list('vehicle_requests', { status: req.query.status }));
    const me = await store.get('couriers', req.auth.courierId);
    const open = await store.list('vehicle_requests', { status: 'OPEN', vehicleType: me.vehicleType });
    const mine = await store.list('vehicle_requests', { courierId: me.id });
    const visible = [...mine, ...open.filter((v) => !v.governorate || v.governorate === me.governorate)];
    res.json(visible.map((v) => forCourier(v, me.id)));
  }));
  r.patch('/:id/assign', requireRole('admin', 'courier'), wrap(async (req, res) => {
    const v = await store.get('vehicle_requests', req.params.id);
    if (!v) throw notFound('Vehicle request');
    if (v.status !== 'OPEN') throw conflict(`Request is ${v.status}`, null, 'REQUEST_TAKEN');
    const courierId = req.auth.role === 'courier' ? req.auth.courierId : req.body?.courierId;
    const c = courierId && await store.get('couriers', courierId);
    if (!c) throw badRequest('Some fields are invalid', { courierId: 'unknown courier' });
    if (c.vehicleType !== v.vehicleType) throw conflict(`This request needs a ${v.vehicleType}`, null, 'VEHICLE_MISMATCH');
    if (v.governorate && c.governorate !== v.governorate) throw conflict('This request is in another governorate', null, 'OTHER_GOVERNORATE');
    // A courier carrying a delivery order cannot take a vehicle job (the other direction is in orders.js).
    const onDelivery = (await store.list('orders', { courierId: c.id })).some((o) => ['ASSIGNED', 'IN_DELIVERY', 'DELAYED'].includes(o.status));
    if (onDelivery) throw conflict('This courier is on a delivery order. Finish it first.', null, 'COURIER_ON_DELIVERY');
    // Only succeeds while it is still open, so two couriers can never take the same job.
    const taken = await store.updateWhere('vehicle_requests', v.id, { status: 'OPEN' }, { courierId, status: 'ASSIGNED', assignedAt: now(), updatedAt: now() });
    if (!taken) throw conflict('Another courier already took this request', null, 'REQUEST_TAKEN');
    res.json(taken);
  }));
  // The courier cannot do the job after all: it goes back to the pool (ASSIGNED -> OPEN).
  r.patch('/:id/release', requireRole('admin', 'courier'), wrap(async (req, res) => {
    const v = await store.get('vehicle_requests', req.params.id);
    if (!v) throw notFound('Vehicle request');
    if (req.auth.role === 'courier' && v.courierId !== req.auth.courierId) throw forbidden('This request is not assigned to you');
    if (v.status !== 'ASSIGNED') throw conflict(`Cannot release a request that is ${v.status}`);
    const released = await store.updateWhere(
      'vehicle_requests', v.id, { status: 'ASSIGNED', courierId: v.courierId },
      { courierId: null, status: 'OPEN', assignedAt: null, updatedAt: now() },
    );
    if (!released) throw conflict('Request changed, refresh and try again');
    res.json(released);
  }));
  r.patch('/:id/status', requireRole('admin', 'courier'), wrap(async (req, res) => {
    const b = check(req.body, { status: { type: 'enum', required: true, values: ['COMPLETED', 'CANCELLED'] } });
    const v = await store.get('vehicle_requests', req.params.id);
    if (!v) throw notFound('Vehicle request');
    if (req.auth.role === 'courier' && v.courierId !== req.auth.courierId) throw forbidden('This request is not assigned to you');
    if (!['OPEN', 'ASSIGNED'].includes(v.status) || (b.status === 'COMPLETED' && v.status !== 'ASSIGNED')) throw conflict(`Cannot move from ${v.status} to ${b.status}`);
    res.json(await store.update('vehicle_requests', v.id, { status: b.status, closedAt: now(), updatedAt: now() }));
  }));
  return r;
}

export function complaintRoutes(store) {
  const r = Router();
  // Customers (no account), merchants and couriers can all file a complaint.
  r.post('/', wrap(async (req, res) => {
    const anon = !req.auth;
    const b = check(req.body, {
      category: { type: 'enum', required: true, values: COMPLAINT_CATEGORIES }, message: { type: 'string', required: true, max: 1000 },
      orderId: { type: 'string', max: 40 }, againstRole: { type: 'enum', values: ['courier', 'merchant', 'platform'], default: 'platform' },
      contactName: { type: 'string', max: 80 }, contactPhone: { type: 'phone', required: anon },
    });
    const order = b.orderId ? await store.get('orders', b.orderId) : null;
    if (b.orderId && !order) throw badRequest('Some fields are invalid', { orderId: 'unknown order' });
    const t = now();
    const doc = {
      id: newId('cmp'), ...b, fromRole: anon ? 'customer' : req.auth.role, fromUserId: req.auth?.userId || null,
      merchantId: order?.merchantId || null, fault: null, status: 'OPEN', resolution: '', createdAt: t, updatedAt: t,
    };
    await store.insert('complaints', doc);
    res.status(201).json(doc);
  }));
  r.get('/mine', requireRole('merchant', 'courier'), wrap(async (req, res) => {
    res.json(await store.list('complaints', { fromUserId: req.auth.userId }));
  }));
  r.get('/', requireRole('admin'), wrap(async (req, res) => {
    if (req.query.status && !COMPLAINT_STATUS.includes(req.query.status)) throw badRequest(`Unknown complaint status: ${req.query.status}`);
    res.json(await store.list('complaints', { status: req.query.status }));
  }));
  r.patch('/:id', requireRole('admin'), wrap(async (req, res) => {
    const b = check(req.body, { status: { type: 'enum', required: true, values: COMPLAINT_STATUS }, resolution: { type: 'string', max: 1000, default: '' }, fault: { type: 'enum', values: COMPLAINT_FAULTS } });
    const cmp = await store.get('complaints', req.params.id);
    if (!cmp) throw notFound('Complaint');
    if (['RESOLVED', 'REJECTED'].includes(b.status) && !b.resolution) throw badRequest('Some fields are invalid', { resolution: 'explain how it was handled' });
    res.json(await store.update('complaints', cmp.id, { status: b.status, resolution: b.resolution, ...(b.fault ? { fault: b.fault } : {}), updatedAt: now() }));
  }));
  return r;
}
