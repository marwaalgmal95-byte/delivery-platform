import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { wrap, conflict, unauthorized, notFound } from '../errors.js';
import { check } from '../validate.js';
import { hashPassword, checkPassword, signToken, publicUser, newId, requireRole } from '../auth.js';
import { config } from '../config.js';
import { GOVERNORATE_IDS, governorateById } from '../governorates.js';

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false, skip: () => process.env.NODE_ENV === "test" });

export function authRoutes(store) {
  const r = Router();

  // Merchant self sign-up = a new tenant on a 14-day Starter trial.
  r.post('/register', limiter, wrap(async (req, res) => {
    const b = check(req.body, {
      businessName: { type: 'string', required: true, max: 80 },
      name: { type: 'string', required: true, max: 80 },
      email: { type: 'email', required: true },
      password: { type: 'password', required: true },
      phone: { type: 'phone', required: true },
      governorate: { type: 'enum', required: true, values: GOVERNORATE_IDS },
      address: { type: 'string', max: 160, default: '' },
      location: { type: 'location' },
    });
    if (await store.findOne('users', { email: b.email })) throw conflict('An account with this email already exists', null, 'EMAIL_TAKEN');
    const t = new Date().toISOString();
    const merchant = {
      id: newId('m'), name: b.businessName, phone: b.phone, governorate: b.governorate, address: b.address,
      location: b.location || governorateById(b.governorate).center, // until the merchant pins the shop on the map
      returnPolicyAccepted: false,
      subscription: { planId: 'STARTER', status: 'TRIAL', startedAt: t, renewsAt: new Date(Date.now() + config.trialDays * 86400000).toISOString(), dedicatedCouriers: 0 },
      createdAt: t, updatedAt: t,
    };
    await store.insert('merchants', merchant);
    const user = { id: newId('u'), email: b.email, name: b.name, role: 'merchant', merchantId: merchant.id, passwordHash: await hashPassword(b.password), createdAt: t };
    await store.insert('users', user);
    res.status(201).json({ token: signToken(user), user: publicUser(user), merchant });
  }));

  r.post('/login', limiter, wrap(async (req, res) => {
    const b = check(req.body, { email: { type: 'email', required: true }, password: { type: 'string', required: true } });
    const user = await store.findOne('users', { email: b.email });
    if (!user || !(await checkPassword(b.password, user.passwordHash))) throw unauthorized('Email or password is incorrect');
    res.json({ token: signToken(user), user: publicUser(user) });
  }));

  r.get('/me', requireRole(), wrap(async (req, res) => {
    const user = await store.get('users', req.auth.userId);
    if (!user) throw notFound('User');
    const [merchant, courier] = await Promise.all([
      user.merchantId ? store.get('merchants', user.merchantId) : null,
      user.courierId ? store.get('couriers', user.courierId) : null,
    ]);
    res.json({ user: publicUser(user), merchant, courier });
  }));

  return r;
}
