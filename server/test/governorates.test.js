import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { setup, newOrder } from './helpers.js';
import { createMemoryStore } from '../src/store/memory.js';
import { seedDemo, DEMO_PASSWORD } from '../src/demo.js';
import { GOVERNORATE_IDS } from '../src/governorates.js';

const IDS = ['CAIRO', 'ALEXANDRIA', 'PORT_SAID', 'SHARQIA', 'LUXOR'];

test('demo data covers the five governorates and every order status, and the ledger balances', async () => {
  const { as, anon, store } = await setup();
  assert.deepEqual(GOVERNORATE_IDS, IDS);
  assert.deepEqual((await anon.get('/api/meta').expect(200)).body.governorates.map((g) => g.id), IDS);
  const stats = (await as('admin').get('/api/stats').expect(200)).body;
  for (const g of stats.byGovernorate) assert.ok(g.orders && g.delivered && g.merchants && g.availableCouriers, g.id);
  assert.ok(Object.values(stats.ordersByStatus).every((n) => n > 0));
  assert.equal((await as('admin').get('/api/ledger/summary').expect(200)).body.balanced, true);
  for (const o of await store.list('orders')) {
    const [m, c] = [await store.get('merchants', o.merchantId), o.courierId && await store.get('couriers', o.courierId)];
    assert.ok(o.governorate === m.governorate && (!c || c.governorate === m.governorate), o.id);
  }
});

test('orders stay inside their governorate: list, accept, dispatch, filters', async () => {
  const { app, as } = await setup();
  const { token } = (await request(app).post('/api/auth/login').send({ email: 'courier10@demo.local', password: DEMO_PASSWORD }).expect(200)).body;
  const luxor = (m, u) => request(app)[m](u).set('Authorization', `Bearer ${token}`);
  const o = (await as('m1').post('/api/orders').send(newOrder()).expect(201)).body;
  assert.equal(o.governorate, 'CAIRO');
  const seen = (await luxor('get', '/api/orders').expect(200)).body;
  assert.ok(seen.length && seen.every((x) => x.governorate === 'LUXOR'));
  assert.equal((await luxor('patch', `/api/orders/${o.id}/assign`).expect(409)).body.error.code, 'OTHER_GOVERNORATE');
  await as('admin').patch(`/api/orders/${o.id}/assign`).send({ courierId: 'c10' }).expect(409);
  await luxor('patch', '/api/couriers/me/location').send({ location: { lat: 30.047, lng: 31.239 } }).expect(200);
  const { candidates, excluded } = (await as('admin').get(`/api/orders/${o.id}/candidates`).expect(200)).body;
  assert.ok(!candidates.length && excluded.some((x) => x.courierId === 'c10' && x.reason === 'OTHER_GOVERNORATE'));
  assert.ok((await as('admin').get('/api/orders?governorate=SHARQIA').expect(200)).body.every((x) => x.governorate === 'SHARQIA'));
  await as('admin').get('/api/orders?governorate=GIZA').expect(400);
});

test('sign-up needs one of the five governorates', async () => {
  const { anon } = await setup();
  const b = { businessName: 'محل', name: 'منى', email: 'g@example.com', password: 'secret123', phone: '01012345678' };
  assert.ok((await anon.post('/api/auth/register').send(b).expect(400)).body.error.details.governorate);
  const { merchant } = (await anon.post('/api/auth/register').send({ ...b, governorate: 'PORT_SAID' }).expect(201)).body;
  assert.equal(merchant.governorate, 'PORT_SAID');
  assert.ok(merchant.location.lat);
});

test('old Riyadh records move to Egypt once, without losing progress', async () => {
  const store = createMemoryStore();
  const t = '2026-12-19T11:00:00.000Z';
  const riyadh = { lat: 24.7, lng: 46.7 };
  await store.insert('merchants', { id: 'm1', name: 'Al Noor Restaurant', location: riyadh, subscription: { planId: 'BUSINESS', status: 'ACTIVE' }, createdAt: t, updatedAt: t });
  await store.insert('couriers', { id: 'c1', name: 'Ahmed Ali', status: 'BUSY', feeCredits: 2, location: riyadh, createdAt: t, updatedAt: t });
  await store.insert('couriers', { id: 'c-x', name: 'Youssef', status: 'OFFLINE', location: null, createdAt: t, updatedAt: t });
  await store.insert('orders', { id: 'ord-1001', merchantId: 'm1', courierId: 'c1', status: 'IN_DELIVERY', address: 'Al Malqa', location: riyadh, history: [], createdAt: t, updatedAt: t });
  await store.insert('orders', { id: 'ord-old', merchantId: 'm1', status: 'DELIVERED', address: 'Al Olaya', location: riyadh, history: [], createdAt: t, updatedAt: t });
  await seedDemo(store);
  const m1 = await store.get('merchants', 'm1');
  assert.ok(m1.name === 'مطعم النور' && m1.location.lat > 29 && m1.subscription.planId === 'BUSINESS');
  const c1 = await store.get('couriers', 'c1');
  assert.ok(c1.governorate === 'CAIRO' && c1.status === 'BUSY' && c1.feeCredits === 2);
  assert.equal((await store.get('couriers', 'c-x')).governorate, 'CAIRO');
  const o = await store.get('orders', 'ord-1001');
  assert.ok(o.status === 'IN_DELIVERY' && o.location.lng < 35);
  assert.deepEqual([(await store.get('orders', 'ord-old')).governorate, (await store.get('orders', 'ord-old')).location], ['CAIRO', null]);
  await store.update('merchants', 'm1', { name: 'اسم جديد' });
  const count = (await store.list('orders')).length;
  await seedDemo(store);
  assert.equal((await store.get('merchants', 'm1')).name, 'اسم جديد', 'a restart never overwrites edits');
  assert.equal((await store.list('orders')).length, count);
});
