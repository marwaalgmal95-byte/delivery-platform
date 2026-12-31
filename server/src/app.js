import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config.js';
import { ApiError, wrap } from './errors.js';
import { readAuth, requireRole } from './auth.js';
import {
  ORDER_STATUS, COURIER_STATUS, TRANSITIONS, STATUS_ACTORS, PLANS, VEHICLE_TYPES, COMPLAINT_CATEGORIES, COMPLAINT_FAULTS, SUPPORT_TYPES,
} from './constants.js';
import { authRoutes } from './routes/auth.js';
import { orderRoutes } from './routes/orders.js';
import { courierRoutes, merchantRoutes, planRoutes } from './routes/people.js';
import { productRoutes } from './routes/products.js';
import { supportRoutes } from './routes/support.js';
import { GOVERNORATES } from './governorates.js';
import { ledgerRoutes, cashByCourier } from './ledger.js';
import { trackRoutes, applicationRoutes, vehicleRoutes, complaintRoutes } from './routes/public.js';

export function createApp(store) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.set('trust proxy', 1); // Render's proxy
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: '100kb' }));
  app.use(readAuth);

  app.get('/api/health', (_req, res) => res.json({ ok: true, version: 2, store: store.kind, time: new Date().toISOString() }));
  app.get('/api/meta', (_req, res) => res.json({
    orderStatuses: Object.keys(ORDER_STATUS), transitions: TRANSITIONS, statusActors: STATUS_ACTORS,
    courierStatuses: Object.keys(COURIER_STATUS), vehicleTypes: VEHICLE_TYPES, complaintCategories: COMPLAINT_CATEGORIES, complaintFaults: COMPLAINT_FAULTS, supportTypes: SUPPORT_TYPES,
    governorates: GOVERNORATES,
    currency: config.currency, platformFee: config.platformFee, defaultDeliveryFee: config.defaultDeliveryFee,
    returnCompensationCredits: config.returnCompensationCredits, slaMinutes: config.slaMinutes,
    deliveryIncludedKm: config.deliveryIncludedKm, deliveryFeePerKm: config.deliveryFeePerKm,
    timezone: config.timezone, maxCashOnHand: config.maxCashOnHand, returnFee: config.returnFee, requireDeliveryCode: config.requireDeliveryCode,
    dispatch: { maxLocationAgeSeconds: config.maxLocationAgeSeconds, maxAttempts: config.maxDispatchAttempts, acceptSeconds: config.acceptSeconds },
  }));

  app.use('/api/auth', authRoutes(store));
  app.use('/api/plans', planRoutes());
  app.use('/api/orders', orderRoutes(store));
  app.use('/api/couriers', courierRoutes(store));
  app.use('/api/merchants', merchantRoutes(store));
  app.use('/api/products', productRoutes(store));
  app.use('/api/support', supportRoutes(store));
  app.use('/api/ledger', ledgerRoutes(store));
  app.use('/api/track', trackRoutes(store));
  app.use('/api/courier-applications', applicationRoutes(store));
  app.use('/api/vehicle-requests', vehicleRoutes(store));
  app.use('/api/complaints', complaintRoutes(store));

  // Ops dashboard numbers.
  app.get('/api/stats', requireRole('admin'), wrap(async (_req, res) => {
    const [orders, couriers, merchants, complaints, apps, vehicles, unread] = await Promise.all([
      store.list('orders'), store.list('couriers'), store.list('merchants'), store.list('complaints'),
      store.list('courier_applications'), store.list('vehicle_requests'),
      store.count('support_threads', { unreadByOps: true }),
    ]);
    const tally = (rows, keys, field = 'status') => Object.fromEntries(keys.map((k) => [k, rows.filter((r) => r[field] === k).length]));
    const active = merchants.filter((m) => m.subscription?.status === 'ACTIVE');
    res.json({
      totalOrders: orders.length,
      ordersByStatus: tally(orders, Object.keys(ORDER_STATUS)),
      byGovernorate: GOVERNORATES.map(({ id, name }) => ({
        id, name, orders: orders.filter((o) => o.governorate === id).length,
        delivered: orders.filter((o) => o.governorate === id && o.status === 'DELIVERED').length,
        merchants: merchants.filter((m) => m.governorate === id).length,
        availableCouriers: couriers.filter((c) => c.governorate === id && c.status === 'AVAILABLE').length,
      })),
      couriersByStatus: tally(couriers, Object.keys(COURIER_STATUS)),
      merchants: { total: merchants.length, active: active.length, byPlan: tally(merchants.map((m) => ({ p: m.subscription?.planId })), PLANS.map((p) => p.id), 'p') },
      mrr: active.reduce((s, m) => s + (m.subscription.monthlyPrice ?? PLANS.find((p) => p.id === m.subscription.planId)?.price ?? 0), 0),
      currency: config.currency,
      openComplaints: complaints.filter((c) => c.status === 'OPEN' || c.status === 'IN_REVIEW').length,
      unreadMessages: unread,
      pendingApplications: apps.filter((a) => a.status === 'PENDING').length,
      escalatedOrders: orders.filter((o) => o.status === 'CREATED' && o.dispatch?.escalatedAt).length,
      cashWithCouriers: Object.values(await cashByCourier(store)).reduce((s, n) => s + n, 0),
      openVehicleRequests: vehicles.filter((v) => v.status === 'OPEN').length,
    });
  }));

  app.use((req, _res, next) => next(new ApiError(404, 'NOT_FOUND', `Route ${req.method} ${req.path} not found`)));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof ApiError) return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: { code: 'BAD_JSON', message: 'Request body is not valid JSON' } });
    if (err.code === 11000) return res.status(409).json({ error: { code: 'DUPLICATE', message: 'This record already exists' } });
    console.error(err);
    res.status(500).json({ error: { code: 'INTERNAL', message: 'Unexpected server error' } });
  });
  return app;
}
