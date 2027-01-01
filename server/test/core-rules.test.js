import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, newOrder } from './helpers.js';
import { haversineKm, expireOffers } from '../src/dispatch.js';
import { postOrder } from '../src/ledger.js';

const create = async (as, extra) => (await as('m1').post('/api/orders').send(newOrder(extra)).expect(201)).body;
const move = (as, who, id, status, note) => as(who).patch(`/api/orders/${id}/status`).send({ status, note });
async function deliver(as, extra, who = 'c1') {
  const o = await create(as, extra);
  await as(who).patch(`/api/orders/${o.id}/assign`).expect(200);
  await move(as, who, o.id, 'IN_DELIVERY').expect(200);
  return (await move(as, who, o.id, 'DELIVERED').expect(200)).body;
}
const here = (as, who, lat = 30.047, lng = 31.24) => as(who).patch('/api/couriers/me/location').send({ location: { lat, lng } }).expect(200);

test('race: one order never goes to two couriers, and the loser is free again', async () => {
  const { as, store } = await setup();
  const o = await create(as);
  const rs = await Promise.all(['c1', 'c2'].map((c) => as(c).patch(`/api/orders/${o.id}/assign`)));
  // The loser gets 409, or 404 if the order was already gone from their list.
  const [ok, lost] = rs.map((r) => r.status).sort();
  assert.ok(ok === 200 && [404, 409].includes(lost), `${ok} ${lost}`);
  const winner = (await store.get('orders', o.id)).courierId;
  assert.equal((await store.get('couriers', winner)).status, 'BUSY');
  assert.equal((await store.get('couriers', winner === 'c1' ? 'c2' : 'c1')).status, 'AVAILABLE');
});

test('race: one courier never gets two orders', async () => {
  const { as, store } = await setup();
  const [a, b] = [await create(as), await create(as)];
  const rs = await Promise.all([a, b].map((o) => as('c1').patch(`/api/orders/${o.id}/assign`)));
  assert.deepEqual(rs.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await store.list('orders', { courierId: 'c1' })).length, 1);
});

test('double tap on DELIVERED posts the money once', async () => {
  const { as } = await setup();
  const o = await create(as);
  await as('c1').patch(`/api/orders/${o.id}/assign`).expect(200);
  await move(as, 'c1', o.id, 'IN_DELIVERY').expect(200);
  const rs = await Promise.all([1, 2].map(() => move(as, 'c1', o.id, 'DELIVERED')));
  assert.deepEqual(rs.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await as('admin').get(`/api/ledger?orderId=${o.id}`).expect(200)).body.length, 1);
  assert.equal((await as('c1').get('/api/couriers/me').expect(200)).body.earningsFeesPaid, 5);
});

test('ledger: delivery is balanced in whole minor units and nobody can edit it', async () => {
  const { as, store } = await setup();
  const o = await deliver(as, { amount: 33.33 });
  const [e] = (await as('admin').get(`/api/ledger?orderId=${o.id}`).expect(200)).body;
  const by = Object.fromEntries(e.lines.map((l) => [l.account, l.amount]));
  assert.deepEqual(by, { courier_cash: 5833, merchant_payable: -3233, courier_payable: -2000, platform_revenue: -600 }); // 3% + 25 delivery + 5 fee
  assert.equal((await as('c1').get('/api/couriers/me').expect(200)).body.cashOnHand, 58.33);
  assert.equal((await as('m1').get('/api/merchants/me/balance').expect(200)).body.due, 32.33);
  assert.equal(await postOrder(store, await store.get('orders', o.id)), null, 'posting again does nothing');
  await as('admin').patch(`/api/ledger/${e.id}`).send({ lines: [] }).expect(404);
  await as('m1').get('/api/ledger').expect(403);
  assert.equal((await as('admin').get('/api/ledger/summary').expect(200)).body.balanced, true);
});

test('no money moves on cancel or a free return; reconcile repairs a lost entry', async () => {
  const { as, store } = await setup();
  const before = (await store.list('ledger')).length; // demo deliveries
  const c = await create(as);
  await move(as, 'm1', c.id, 'CANCELLED').expect(200);
  const r = await create(as);
  await as('c1').patch(`/api/orders/${r.id}/assign`).expect(200);
  await move(as, 'c1', r.id, 'IN_DELIVERY').expect(200);
  await move(as, 'c1', r.id, 'RETURNED', 'No answer').expect(200);
  assert.equal((await store.list('ledger')).length, before);
  assert.ok(await postOrder(store, { ...(await store.get('orders', r.id)), returnFee: 10 }), 'a return fee, when set, is charged to the merchant');
  assert.equal((await as('m1').get('/api/merchants/me/balance').expect(200)).body.due, -10);
  await store.insert('orders', { id: 'lost', merchantId: 'm1', courierId: 'c1', status: 'DELIVERED', amount: 10, history: [], fees: { deliveryFee: 25, merchantCommission: 0.3, courierPlatformFee: 5 } });
  assert.equal((await as('admin').post('/api/ledger/reconcile').expect(200)).body.posted, 1);
  assert.equal((await as('admin').post('/api/ledger/reconcile').expect(200)).body.posted, 0);
});

test('settlement: shortage needs a note, is recorded, and can be reversed once', async () => {
  const { as } = await setup();
  const demoCash = (await as('admin').get('/api/stats').expect(200)).body.cashWithCouriers;
  await deliver(as, { amount: 100 });
  const settle = (b) => as('admin').post('/api/couriers/c1/settlements').send(b);
  assert.ok((await settle({ receivedAmount: 120 }).expect(400)).body.error.details.note);
  const s = (await settle({ receivedAmount: 120, note: '5 missing' }).expect(201)).body;
  assert.equal(s.shortage, 5);
  assert.equal((await settle({ receivedAmount: 0 }).expect(409)).body.error.code, 'NOTHING_TO_SETTLE');
  const rev = () => as('admin').post(`/api/ledger/${encodeURIComponent(s.id)}/reverse`).send({ reason: 'Wrong count' });
  await rev().expect(201);
  await rev().expect(409);
  assert.equal((await as('c1').get('/api/couriers/me').expect(200)).body.cashOnHand, 125);
  const rs = await Promise.all([1, 2].map(() => settle({ receivedAmount: 125 })));
  assert.deepEqual(rs.map((r) => r.status).sort(), [201, 409]);
  assert.equal((await as('admin').get('/api/stats').expect(200)).body.cashWithCouriers, demoCash);
});

test('a courier at the cash limit gets no new orders until settled', async () => {
  const { as } = await setup();
  await deliver(as, { amount: 2975 });
  const o = await create(as);
  assert.equal((await as('c1').patch(`/api/orders/${o.id}/assign`).expect(409)).body.error.code, 'CASH_LIMIT_REACHED');
  await here(as, 'c1');
  assert.ok((await as('admin').get(`/api/orders/${o.id}/candidates`).expect(200)).body.excluded.some((x) => x.courierId === 'c1' && x.reason === 'CASH_LIMIT_REACHED'));
  await as('admin').post('/api/couriers/c1/settlements').send({ receivedAmount: 3000 }).expect(201);
  await as('c1').patch(`/api/orders/${o.id}/assign`).expect(200);
});

test('dispatch: nearest fresh courier first, skips who released it, then escalates', async () => {
  const { as } = await setup();
  assert.ok(Math.abs(haversineKm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }) - 111.19) < 0.1);
  const o = await create(as);
  const go = () => as('m1').post(`/api/orders/${o.id}/dispatch`);
  const esc = (await go().expect(409)).body.error;
  assert.equal(esc.code, 'DISPATCH_ESCALATED');
  assert.ok(esc.details.excluded.some((x) => x.reason === 'STALE_LOCATION'));
  assert.equal((await as('admin').get('/api/stats').expect(200)).body.escalatedOrders, 1);
  await here(as, 'c1', 30.1, 31.25);
  await here(as, 'c2', 30.0475, 31.2395);
  assert.equal((await go().expect(200)).body.courierId, 'c2');
  assert.equal((await as('admin').get('/api/stats').expect(200)).body.escalatedOrders, 0);
  await move(as, 'c2', o.id, 'CREATED', 'Flat tyre').expect(200);
  assert.equal((await go().expect(200)).body.courierId, 'c1');
  await move(as, 'c1', o.id, 'CREATED').expect(200);
  await go().expect(409);
  await as('m2').post(`/api/orders/${o.id}/dispatch`).expect(404);
  await as('c1').post(`/api/orders/${o.id}/dispatch`).expect(403);
});

test('tracking link is secret: not guessable from the order id, never shown to couriers, expires', async () => {
  const { as, anon, store } = await setup();
  const o = await create(as);
  assert.match(o.trackingPath, /^\/track\/[0-9a-f]{32}$/);
  await anon.get(`/api/track/${o.id}`).expect(404);
  assert.equal((await anon.get(`/api${o.trackingPath}`).expect(200)).body.id, o.id);
  assert.equal((await as('m1').get(`/api/orders/${o.id}`).expect(200)).body.trackingPath, o.trackingPath);
  const seen = JSON.stringify([(await as('c1').get('/api/orders')).body, (await as('c1').patch(`/api/orders/${o.id}/assign`)).body, (await move(as, 'c1', o.id, 'IN_DELIVERY')).body]);
  assert.ok(!seen.includes(o.trackingToken) && !seen.includes('trackingPath'));
  await store.update('orders', o.id, { trackingExpiresAt: '2020-01-01T00:00:00.000Z' });
  await anon.get(`/api${o.trackingPath}`).expect(404);
  await anon.get('/api/track/ord-1001').expect(200); // demo orders keep their short link
});

test('offer: confirmed offers stay, unanswered ones move to the next courier, then escalate', async () => {
  const { as, store } = await setup();
  await here(as, 'c1', 30.0475, 31.2395);
  await here(as, 'c2', 30.1, 31.25);
  const o = await create(as);
  const now = () => store.get('orders', o.id);
  const offer = (await as('m1').post(`/api/orders/${o.id}/dispatch`).expect(200)).body;
  assert.equal(offer.courierId, 'c1');
  assert.ok(offer.dispatch.respondBy > new Date().toISOString());
  await expireOffers(store);
  assert.equal((await now()).courierId, 'c1', 'still inside the time limit');
  const late = async () => store.update('orders', o.id, { dispatch: { ...(await now()).dispatch, respondBy: '2020-01-01T00:00:00.000Z' } });
  await late();
  await expireOffers(store);
  assert.equal((await now()).courierId, 'c2');
  assert.equal((await store.get('couriers', 'c1')).status, 'AVAILABLE');
  assert.ok([404, 409].includes((await as('c1').patch(`/api/orders/${o.id}/confirm`)).status));
  assert.equal((await as('c2').patch(`/api/orders/${o.id}/confirm`).expect(200)).body.dispatch.respondBy, null);
  await expireOffers(store);
  assert.equal((await now()).courierId, 'c2', 'confirmed orders never expire');
  await late();
  await expireOffers(store);
  assert.equal((await now()).status, 'CREATED');
  assert.ok((await now()).dispatch.escalatedAt);
  await as('c1').patch(`/api/orders/${o.id}/assign`).expect(200);
  await expireOffers(store);
  assert.equal((await now()).courierId, 'c1', 'an order taken by hand has no time limit');
});

test('delivery fee comes from the server: flat near the merchant, per km after that', async () => {
  const { as } = await setup();
  const m = (await as('m1').get('/api/merchants/me').expect(200)).body.location;
  const at = (km) => ({ lat: m.lat + km / 111.195, lng: m.lng });
  const quote = async (km) => (await as('m1').post('/api/orders/quote').send({ location: at(km) }).expect(200)).body.deliveryFee;
  assert.equal(await quote(3), 25);
  assert.equal(await quote(7.5), 34);
  assert.equal((await create(as, { location: at(7.5), deliveryFee: 1 })).deliveryFee, 34, 'a merchant cannot send their own fee');
  await as('c1').post('/api/orders/quote').send({ location: m }).expect(403);
});

test('return reason: only operations decide, and a courier return leaves the plan usage', async () => {
  const { as } = await setup();
  const o = (await as('m1').post('/api/orders').send(newOrder()).expect(201)).body;
  await as('admin').patch(`/api/orders/${o.id}/return-fault`).send({ fault: 'courier' }).expect(409);
  await as('c1').patch(`/api/orders/${o.id}/assign`).expect(200);
  await as('c1').patch(`/api/orders/${o.id}/status`).send({ status: 'IN_DELIVERY' }).expect(200);
  await as('c1').patch(`/api/orders/${o.id}/status`).send({ status: 'RETURNED', note: 'العنوان غلط' }).expect(200);
  const used = async () => (await as('m1').get('/api/merchants/me').expect(200)).body.usage.ordersThisMonth;
  const before = await used();
  await as('m1').patch(`/api/orders/${o.id}/return-fault`).send({ fault: 'courier' }).expect(403);
  await as('admin').patch(`/api/orders/${o.id}/return-fault`).send({ fault: 'weather' }).expect(400);
  await as('admin').patch(`/api/orders/${o.id}/return-fault`).send({ fault: 'customer' }).expect(200);
  assert.equal(await used(), before);
  assert.equal((await as('admin').patch(`/api/orders/${o.id}/return-fault`).send({ fault: 'courier' }).expect(200)).body.returnFault, 'courier');
  assert.equal(await used(), before - 1);
});

test('couriers see where to collect the order; Business has 1,000 orders a month', async () => {
  const { as, anon } = await setup();
  const o = (await as('c1').get('/api/orders?scope=available').expect(200)).body.find((x) => x.id === 'ord-1001');
  assert.equal(o.pickup.name, 'مطعم النور');
  assert.ok(o.pickup.address && o.pickup.location.lat);
  assert.equal(o.customerPhone, null);
  assert.equal((await as('c1').get('/api/orders/ord-1001').expect(200)).body.pickup.name, 'مطعم النور');
  assert.equal((await anon.get('/api/plans').expect(200)).body.find((p) => p.id === 'BUSINESS').monthlyOrderLimit, 1000);
});

test('demo data: 20 merchants and 20 couriers, four in each governorate, all able to sign in', async () => {
  const { store, anon } = await setup();
  for (const name of ['merchants', 'couriers']) {
    const rows = await store.list(name);
    assert.equal(rows.length, 20);
    const per = {};
    for (const r of rows) per[r.governorate] = (per[r.governorate] || 0) + 1;
    assert.deepEqual(Object.values(per), [4, 4, 4, 4, 4]);
  }
  assert.equal((await store.list('orders')).length, 60);
  for (const who of ['merchant20', 'courier20']) await anon.post('/api/auth/login').send({ email: `${who}@demo.local`, password: 'Demo@1234' }).expect(200);
});
