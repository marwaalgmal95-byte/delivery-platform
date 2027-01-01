import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, newOrder } from './helpers.js';

test('health and public meta/plans', async () => {
  const { anon } = await setup();
  assert.equal((await anon.get('/api/health').expect(200)).body.version, 2);
  const plans = (await anon.get('/api/plans').expect(200)).body;
  assert.deepEqual(plans.map((p) => p.id), ['STARTER', 'GROWTH', 'BUSINESS', 'FLEET']);
  const meta = (await anon.get('/api/meta').expect(200)).body;
  assert.ok(meta.orderStatuses.includes('RETURNED'));
});

test('auth: register a new merchant tenant, login, me; bad credentials', async () => {
  const { anon } = await setup();
  const reg = await anon.post('/api/auth/register').send({ businessName: 'Cairo Bakery', name: 'Mona', email: 'Mona@Bakery.com', password: 'secret123', phone: '01012345678', governorate: 'CAIRO' }).expect(201);
  assert.equal(reg.body.merchant.subscription.planId, 'STARTER');
  assert.equal(reg.body.merchant.subscription.status, 'TRIAL');
  await anon.post('/api/auth/register').send({ businessName: 'X', name: 'Y', email: 'mona@bakery.com', password: 'secret123', phone: '01012345678', governorate: 'CAIRO' }).expect(409);
  const login = await anon.post('/api/auth/login').send({ email: 'mona@bakery.com', password: 'secret123' }).expect(200);
  const me = await anon.get('/api/auth/me').set('Authorization', `Bearer ${login.body.token}`).expect(200);
  assert.equal(me.body.user.role, 'merchant');
  await anon.post('/api/auth/login').send({ email: 'mona@bakery.com', password: 'wrong-pass' }).expect(401);
  await anon.get('/api/orders').expect(401);
  await anon.get('/api/orders').set('Authorization', 'Bearer garbage').expect(401);
});

test('tenancy: merchants only see their own orders', async () => {
  const { as } = await setup();
  const o = (await as('m1').post('/api/orders').send(newOrder()).expect(201)).body;
  assert.equal(o.merchantId, 'm1');
  assert.ok((await as('m1').get('/api/orders').expect(200)).body.every((x) => x.merchantId === 'm1'));
  assert.ok((await as('m2').get('/api/orders').expect(200)).body.every((x) => x.merchantId === 'm2'));
  await as('m2').get(`/api/orders/${o.id}`).expect(404);
  await as('m2').patch(`/api/orders/${o.id}/status`).send({ status: 'CANCELLED' }).expect(404);
});

test('orders require two different customer phones', async () => {
  const { as } = await setup();
  const r = await as('m1').post('/api/orders').send(newOrder({ customerPhoneAlt: undefined })).expect(400);
  assert.ok(r.body.error.details.customerPhoneAlt);
  await as('m1').post('/api/orders').send(newOrder({ customerPhoneAlt: '01200000099' })).expect(400);
  await as('c1').post('/api/orders').send(newOrder()).expect(403);
});

test('full cycle with fees, priority for return-policy merchants, phones hidden until assigned', async () => {
  const { as, store } = await setup();
  const o = (await as('m1').post('/api/orders').send(newOrder({ amount: 200 })).expect(201)).body;
  const avail = (await as('c1').get('/api/orders').expect(200)).body;
  assert.equal(avail[0].priority, true, 'm1 accepted the return policy, so its orders come first');
  const mine = avail.find((x) => x.id === o.id);
  assert.equal(mine.customerPhone, null);
  const assigned = (await as('c1').patch(`/api/orders/${o.id}/assign`).send({ courierId: 'c2' }).expect(200)).body;
  assert.equal(assigned.courierId, 'c1', 'a courier can only assign to themself');
  assert.equal((await as('c1').get(`/api/orders/${o.id}`).expect(200)).body.customerPhone, '01200000099');
  await as('c2').patch(`/api/orders/${o.id}/status`).send({ status: 'IN_DELIVERY' }).expect(404);
  await as('c1').patch(`/api/orders/${o.id}/status`).send({ status: 'DELIVERED' }).expect(409);
  await as('c1').patch(`/api/orders/${o.id}/status`).send({ status: 'IN_DELIVERY' }).expect(200);
  const done = (await as('c1').patch(`/api/orders/${o.id}/status`).send({ status: 'DELIVERED' }).expect(200)).body;
  assert.deepEqual(done.history.map((h) => h.status), ['CREATED', 'ASSIGNED', 'IN_DELIVERY', 'DELIVERED']);
  assert.equal(done.fees.commissionPct, 3); // GROWTH plan
  assert.equal(done.fees.merchantCommission, 6);
  assert.equal(done.fees.courierPlatformFee, 5);
  const c1 = await store.get('couriers', 'c1');
  assert.equal(c1.status, 'AVAILABLE');
  assert.equal(c1.earningsFeesPaid, 5);
});

test('returns: reason required, courier gets 3 fee-free orders, next delivery is waived', async () => {
  const { as, store } = await setup();
  const o = (await as('m1').post('/api/orders').send(newOrder()).expect(201)).body;
  await as('c1').patch(`/api/orders/${o.id}/assign`).expect(200);
  await as('c1').patch(`/api/orders/${o.id}/status`).send({ status: 'IN_DELIVERY' }).expect(200);
  await as('c1').patch(`/api/orders/${o.id}/status`).send({ status: 'RETURNED' }).expect(400);
  const ret = (await as('c1').patch(`/api/orders/${o.id}/status`).send({ status: 'RETURNED', note: 'Customer unreachable on both phones' }).expect(200)).body;
  assert.equal(ret.returnReason, 'Customer unreachable on both phones');
  assert.equal((await store.get('couriers', 'c1')).feeCredits, 3);
  const o2 = (await as('m1').post('/api/orders').send(newOrder()).expect(201)).body;
  await as('c1').patch(`/api/orders/${o2.id}/assign`).expect(200);
  await as('c1').patch(`/api/orders/${o2.id}/status`).send({ status: 'IN_DELIVERY' }).expect(200);
  const d = (await as('c1').patch(`/api/orders/${o2.id}/status`).send({ status: 'DELIVERED' }).expect(200)).body;
  assert.equal(d.fees.courierFeeWaived, true);
  assert.equal(d.fees.courierPlatformFee, 0);
  assert.equal((await store.get('couriers', 'c1')).feeCredits, 2);
});

test('role rules: merchant cancels, courier cannot cancel, release puts order back', async () => {
  const { as } = await setup();
  const o = (await as('m1').post('/api/orders').send(newOrder()).expect(201)).body;
  await as('c1').patch(`/api/orders/${o.id}/assign`).expect(200);
  await as('c1').patch(`/api/orders/${o.id}/status`).send({ status: 'CANCELLED' }).expect(403);
  const back = (await as('c1').patch(`/api/orders/${o.id}/status`).send({ status: 'CREATED', note: 'Bike broke' }).expect(200)).body;
  assert.equal(back.courierId, null);
  await as('m1').patch(`/api/orders/${o.id}/status`).send({ status: 'CANCELLED' }).expect(200);
});

test('plans: limit enforced, upgrade lifts it, Fleet needs courier count, cancelled blocks', async () => {
  const { as, store } = await setup();
  await store.update('merchants', 'm2', { subscription: { planId: 'STARTER', status: 'ACTIVE', renewsAt: '2999-01-01T00:00:00.000Z' } });
  const t = new Date().toISOString();
  for (let i = 0; i < 49; i++) await store.insert('orders', { id: `bulk-${i}`, merchantId: 'm2', status: 'DELIVERED', history: [], createdAt: t, updatedAt: t });
  const r = await as('m2').post('/api/orders').send(newOrder()).expect(402);
  assert.equal(r.body.error.code, 'PLAN_LIMIT_REACHED');
  await as('m2').post('/api/merchants/me/subscription').send({ planId: 'FLEET' }).expect(400);
  const sub = (await as('m2').post('/api/merchants/me/subscription').send({ planId: 'FLEET', dedicatedCouriers: 3 }).expect(200)).body.subscription;
  assert.equal(sub.monthlyPrice, 4500);
  await as('m2').post('/api/orders').send(newOrder()).expect(201);
  const me = (await as('m2').get('/api/merchants/me').expect(200)).body;
  assert.equal(me.usage.monthlyOrderLimit, null);
  await as('m2').post('/api/merchants/me/subscription/cancel').expect(200);
  await as('m2').post('/api/orders').send(newOrder()).expect(402);
});

test('public tracking hides phones; rating needs delivery + matching phone; average updates', async () => {
  const { as, anon, store } = await setup();
  const o = (await as('m1').post('/api/orders').send(newOrder()).expect(201)).body;
  const tr = (await anon.get(`/api${o.trackingPath}`).expect(200)).body;
  assert.equal(tr.customerPhone, undefined);
  assert.equal(tr.merchantName, 'مطعم النور');
  await anon.post(`/api${o.trackingPath}/rating`).send({ phone: '01200000099', stars: 5 }).expect(409);
  await as('c1').patch(`/api/orders/${o.id}/assign`).expect(200);
  await as('c1').patch(`/api/orders/${o.id}/status`).send({ status: 'IN_DELIVERY' }).expect(200);
  await as('c1').patch(`/api/orders/${o.id}/status`).send({ status: 'DELIVERED' }).expect(200);
  await anon.post(`/api${o.trackingPath}/rating`).send({ phone: '01299999999', stars: 5 }).expect(404);
  await anon.post(`/api${o.trackingPath}/rating`).send({ phone: '01200000098', stars: 4, comment: 'Fast' }).expect(201);
  await anon.post(`/api${o.trackingPath}/rating`).send({ phone: '01200000098', stars: 4 }).expect(409);
  assert.equal((await store.get('couriers', 'c1')).ratingAvg, 4);
  assert.equal((await as('c1').get('/api/couriers/c1/ratings').expect(200)).body.length, 1);
  await as('c1').get('/api/couriers/c2/ratings').expect(404);
});

test('courier applications: apply, duplicate blocked, admin approves, new courier can log in', async () => {
  const { anon, as } = await setup();
  const body = { name: 'Youssef', email: 'youssef@mail.com', password: 'courier123', phone: '01099998888', governorate: 'CAIRO', city: 'القاهرة', vehicleType: 'motorcycle' };
  const app = (await anon.post('/api/courier-applications').send(body).expect(201)).body;
  assert.equal(app.passwordHash, undefined);
  await anon.post('/api/courier-applications').send(body).expect(409);
  await as('m1').get('/api/courier-applications').expect(403);
  const ok = (await as('admin').patch(`/api/courier-applications/${app.id}`).send({ status: 'APPROVED' }).expect(200)).body;
  assert.ok(ok.courierId);
  const login = await anon.post('/api/auth/login').send({ email: 'youssef@mail.com', password: 'courier123' }).expect(200);
  assert.equal(login.body.user.role, 'courier');
  await as('admin').patch(`/api/courier-applications/${app.id}`).send({ status: 'REJECTED' }).expect(409);
});

test('vehicle requests: price estimate, courier with matching vehicle takes it, completes it', async () => {
  const { anon, as } = await setup();
  const v = (await anon.post('/api/vehicle-requests').send({
    vehicleType: 'car', pickupAddress: 'Warehouse A', dropoffAddress: 'Shop B', distanceKm: 10,
    scheduledAt: '2026-12-30T09:00:00Z', cargoDescription: '12 boxes', contactName: 'Hany', contactPhone: '01011112222',
  }).expect(201)).body;
  assert.equal(v.estimatedPrice, 120);
  await as('c1').patch(`/api/vehicle-requests/${v.id}/assign`).expect(409); // c1 rides a motorcycle
  assert.ok((await as('c2').get('/api/vehicle-requests').expect(200)).body.some((x) => x.id === v.id));
  await as('c2').patch(`/api/vehicle-requests/${v.id}/assign`).expect(200);
  await as('c2').patch(`/api/vehicle-requests/${v.id}/assign`).expect(409); // already taken
  // The phone shows only once the job is the courier's; giving it back hides it again
  assert.equal((await as('c2').get('/api/vehicle-requests')).body.find((x) => x.id === v.id).contactPhone, '01011112222');
  await as('c1').patch(`/api/vehicle-requests/${v.id}/release`).expect(403);
  await as('c2').patch(`/api/vehicle-requests/${v.id}/release`).expect(200);
  assert.equal((await as('c2').get('/api/vehicle-requests')).body.find((x) => x.id === v.id).contactPhone, null);
  const far = (await anon.post('/api/vehicle-requests').send({ governorate: 'LUXOR', vehicleType: 'car', pickupAddress: 'A', dropoffAddress: 'B', distanceKm: 5, scheduledAt: '2026-12-30T09:00:00Z', cargoDescription: 'boxes', contactName: 'Hany', contactPhone: '01011112222' }).expect(201)).body;
  await as('c2').patch(`/api/vehicle-requests/${far.id}/assign`).expect(409); // another governorate
  const both = await Promise.all([1, 2].map(() => as('c2').patch(`/api/vehicle-requests/${v.id}/assign`)));
  assert.deepEqual(both.map((x) => x.status).sort(), [200, 409]);
  await as('c1').patch(`/api/vehicle-requests/${v.id}/status`).send({ status: 'COMPLETED' }).expect(403);
  assert.equal((await as('c2').patch(`/api/vehicle-requests/${v.id}/status`).send({ status: 'COMPLETED' }).expect(200)).body.status, 'COMPLETED');
});

test('complaints: anonymous needs a phone, roles tagged, admin resolves with a note, stats count them', async () => {
  const { anon, as } = await setup();
  await anon.post('/api/complaints').send({ category: 'DELAY', message: 'Late' }).expect(400);
  const c = (await anon.post('/api/complaints').send({ category: 'DELAY', message: 'Late 40 min', orderId: 'ord-1001', againstRole: 'courier', contactPhone: '01240000001' }).expect(201)).body;
  assert.equal(c.fromRole, 'customer');
  const mc = (await as('m1').post('/api/complaints').send({ category: 'PAYMENT', message: 'Fee wrong' }).expect(201)).body;
  assert.equal(mc.fromRole, 'merchant');
  assert.equal((await as('m1').get('/api/complaints/mine').expect(200)).body.length, 1);
  assert.equal((await as('admin').get('/api/stats').expect(200)).body.openComplaints, 4, '2 new + 2 demo');
  await as('admin').patch(`/api/complaints/${c.id}`).send({ status: 'RESOLVED' }).expect(400);
  await as('admin').patch(`/api/complaints/${c.id}`).send({ status: 'RESOLVED', resolution: 'Courier warned, fee refunded' }).expect(200);
  await as('m1').get('/api/stats').expect(403);
});
