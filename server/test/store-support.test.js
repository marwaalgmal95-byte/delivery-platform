import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, newOrder } from './helpers.js';

test('products: a merchant manages only their own store', async () => {
  const { as, anon } = await setup();
  const p = (await as('m1').post('/api/products').send({ name: 'كشري', price: 40.456, stock: 5 }).expect(201)).body;
  assert.equal(p.price, 40.46);
  assert.ok((await as('m1').get('/api/products').expect(200)).body.some((x) => x.id === p.id));
  assert.ok(!(await as('m2').get('/api/products').expect(200)).body.some((x) => x.id === p.id));
  await as('m2').patch(`/api/products/${p.id}`).send({ price: 1 }).expect(404);
  await as('m2').del(`/api/products/${p.id}`).expect(404);
  await as('c1').get('/api/products').expect(403);
  await anon.get('/api/products').expect(401);
  await as('m1').post('/api/products').send({ name: 'x', price: -1 }).expect(400);
  assert.equal((await as('m1').patch(`/api/products/${p.id}`).send({ stock: null }).expect(200)).body.stock, null);
  await as('m1').del(`/api/products/${p.id}`).expect(200);
  assert.ok(!(await as('m1').get('/api/products').expect(200)).body.some((x) => x.id === p.id));
});

test('orders with items: server price, stock taken once, back on cancel, never below zero', async () => {
  const { as, store } = await setup();
  const p = (await as('m1').post('/api/products').send({ name: 'كشري', price: 40, stock: 3 }).expect(201)).body;
  const q = (await as('m1').post('/api/products').send({ name: 'رز بلبن', price: 15, stock: 10 }).expect(201)).body;
  const order = (items, extra) => as('m1').post('/api/orders').send({ ...newOrder(), amount: 1, items, ...extra });
  const o = (await order([{ productId: p.id, qty: 2 }]).expect(201)).body;
  assert.equal(o.amount, 80);
  assert.deepEqual(o.items, [{ productId: p.id, name: 'كشري', price: 40, qty: 2 }]);
  const stock = async (x) => (await store.get('products', x.id)).stock;
  assert.equal(await stock(p), 1);
  const refused = await order([{ productId: q.id, qty: 4 }, { productId: p.id, qty: 2 }]).expect(409);
  assert.equal(refused.body.error.code, 'OUT_OF_STOCK');
  assert.equal(refused.body.error.details.left, 1);
  assert.equal(await stock(q), 10, 'the first line goes back when the second fails');
  const race = await Promise.all([order([{ productId: p.id, qty: 1 }]), order([{ productId: p.id, qty: 1 }])]);
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
  await as('m1').patch(`/api/orders/${o.id}/status`).send({ status: 'CANCELLED' }).expect(200);
  assert.equal(await stock(p), 2);
  await as('m2').post('/api/orders').send({ ...newOrder(), items: [{ productId: p.id, qty: 1 }] }).expect(400);
  for (const bad of [[], 'x', [{ productId: p.id, qty: 0 }], [{ productId: p.id, qty: 1 }, { productId: p.id, qty: 1 }]]) await order(bad).expect(400);
  await as('m1').post('/api/orders').send({ ...newOrder(), amount: undefined }).expect(400);
});

test('support: merchant asks, operations answer, other merchants never see it', async () => {
  const { as } = await setup();
  const t = (await as('m1').post('/api/support').send({ type: 'QUESTION', message: 'امتى التحويل؟' }).expect(201)).body;
  const seen = async (who) => (await as(who).get('/api/support').expect(200)).body.find((x) => x.id === t.id);
  assert.equal((await seen('admin')).unread, true);
  assert.equal((await seen('admin')).merchantName, 'مطعم النور');
  assert.equal(await seen('m2'), undefined);
  await as('m2').post(`/api/support/${t.id}/messages`).send({ message: 'hi' }).expect(404);
  await as('c1').get('/api/support').expect(403);
  assert.equal((await as('admin').get('/api/stats').expect(200)).body.unreadMessages, 1);
  await as('admin').post(`/api/support/${t.id}/messages`).send({ message: 'كل يوم خميس' }).expect(201);
  let mine = await seen('m1');
  assert.equal(mine.status, 'ANSWERED');
  assert.equal(mine.unread, true);
  assert.deepEqual(mine.messages.map((m) => m.from), ['merchant', 'operations']);
  await as('m1').post(`/api/support/${t.id}/read`).expect(200);
  assert.equal((await seen('m1')).unread, false);
  await as('m1').patch(`/api/support/${t.id}`).send({ status: 'CLOSED' }).expect(403);
  await as('admin').patch(`/api/support/${t.id}`).send({ status: 'CLOSED' }).expect(200);
  await as('m1').post(`/api/support/${t.id}/messages`).send({ message: 'تمام' }).expect(201);
  mine = await seen('m1');
  assert.equal(mine.status, 'OPEN');
  await as('m1').post('/api/support').send({ type: 'ORDER', message: 'x', orderId: 'ord-1002' }).expect(400); // another merchant's order
});

test('feedback: only reviewed customer complaints, and only the merchant\'s fault lowers the rating', async () => {
  const { as, anon, store } = await setup();
  const mine = (await store.list('orders', { status: 'DELIVERED' })).find((o) => ['m1', 'm2'].includes(o.merchantId));
  const [me, other] = mine.merchantId === 'm1' ? ['m1', 'm2'] : ['m2', 'm1'];
  const complain = async (category) => (await anon.post('/api/complaints').send({ category, message: 'مشكلة', orderId: mine.id, contactPhone: '01200000099' }).expect(201)).body.id;
  const a = await complain('DELAY'); const b = await complain('WRONG_ITEM');
  const feedback = async () => (await as(me).get('/api/merchants/me/feedback').expect(200)).body;
  assert.equal((await feedback()).items.length, 0);
  assert.equal((await feedback()).rating, 5);
  await as('admin').patch(`/api/complaints/${a}`).send({ status: 'RESOLVED', resolution: 'المندوب اتأخر', fault: 'courier' }).expect(200);
  assert.equal((await feedback()).rating, 5);
  await as('admin').patch(`/api/complaints/${b}`).send({ status: 'RESOLVED', resolution: 'صنف غلط', fault: 'merchant' }).expect(200);
  const f = await feedback();
  assert.ok(f.rating < 5);
  assert.equal(f.items.length, 2);
  assert.equal(JSON.stringify(f).includes('01200000099'), false);
  assert.equal((await as(other).get('/api/merchants/me/feedback').expect(200)).body.items.length, 0);
});
