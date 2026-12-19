import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createMemoryStore } from '../src/store/memory.js';

let app, store;
beforeEach(async () => { store = createMemoryStore(); app = createApp(store); });

const newOrder = { merchantId: 'm1', customerName: 'Test', customerPhone: '0500', address: 'Riyadh', amount: 50, location: { lat: 24.7, lng: 46.7 } };

test('health', async () => {
  const r = await request(app).get('/api/health').expect(200);
  assert.equal(r.body.ok, true);
});

test('full order cycle: CREATED -> ASSIGNED -> IN_DELIVERY -> DELIVERED', async () => {
  const created = (await request(app).post('/api/orders').send(newOrder).expect(201)).body;
  assert.equal(created.status, 'CREATED');

  const available = (await request(app).get('/api/orders?status=CREATED').expect(200)).body;
  assert.ok(available.some((o) => o.id === created.id));

  const assigned = (await request(app).patch(`/api/orders/${created.id}/assign`).send({ courierId: 'c1' }).expect(200)).body;
  assert.equal(assigned.status, 'ASSIGNED');
  assert.equal((await request(app).get('/api/couriers/c1')).body.status, 'BUSY');

  await request(app).patch(`/api/orders/${created.id}/status`).send({ status: 'IN_DELIVERY' }).expect(200);
  const delivered = (await request(app).patch(`/api/orders/${created.id}/status`).send({ status: 'DELIVERED' }).expect(200)).body;
  assert.equal(delivered.status, 'DELIVERED');
  assert.deepEqual(delivered.history.map((h) => h.status), ['CREATED', 'ASSIGNED', 'IN_DELIVERY', 'DELIVERED']);
  assert.equal((await request(app).get('/api/couriers/c1')).body.status, 'AVAILABLE');

  const tracked = (await request(app).get(`/api/orders/${created.id}`).expect(200)).body;
  assert.equal(tracked.status, 'DELIVERED');
});

test('rejects invalid transitions and bad input', async () => {
  const o = (await request(app).post('/api/orders').send(newOrder)).body;
  await request(app).patch(`/api/orders/${o.id}/status`).send({ status: 'DELIVERED' }).expect(409);
  await request(app).patch(`/api/orders/${o.id}/assign`).send({ courierId: 'c3' }).expect(409); // OFFLINE
  await request(app).post('/api/orders').send({ merchantId: 'm1' }).expect(400);
  await request(app).post('/api/orders').send({ ...newOrder, merchantId: 'nope' }).expect(400);
  await request(app).get('/api/orders/does-not-exist').expect(404);
  await request(app).get('/api/orders?status=WRONG').expect(400);
});

test('courier release puts order back to CREATED and frees courier', async () => {
  const o = (await request(app).post('/api/orders').send(newOrder)).body;
  await request(app).patch(`/api/orders/${o.id}/assign`).send({ courierId: 'c2' }).expect(200);
  const back = (await request(app).patch(`/api/orders/${o.id}/status`).send({ status: 'CREATED', note: 'Rejected' }).expect(200)).body;
  assert.equal(back.courierId, null);
  assert.equal((await request(app).get('/api/couriers/c2')).body.status, 'AVAILABLE');
});

test('stats counts', async () => {
  const r = (await request(app).get('/api/stats').expect(200)).body;
  assert.equal(r.totalOrders, 2);
  assert.equal(r.ordersByStatus.CREATED, 2);
});
