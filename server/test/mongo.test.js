// Same race checks against a real MongoDB. Runs only when TEST_MONGODB_URI is set (CI starts one).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createMongoStore } from '../src/store/mongo.js';
import { seedDemo, DEMO_PASSWORD } from '../src/demo.js';
import { newOrder } from './helpers.js';

const uri = process.env.TEST_MONGODB_URI;
test('mongo: accept race, double delivery and double settlement each count once', { skip: !uri }, async () => {
  const store = createMongoStore(uri);
  await store.connect();
  try {
    await seedDemo(store);
    const app = createApp(store);
    const tok = {};
    for (const who of ['admin', 'merchant1', 'courier1', 'courier2']) {
      tok[who] = (await request(app).post('/api/auth/login').send({ email: `${who}@demo.local`, password: DEMO_PASSWORD })).body.token;
    }
    const call = (who, method, url, body) => request(app)[method](url).set('Authorization', `Bearer ${tok[who]}`).send(body);
    for (let i = 0; i < 10; i++) {
      const o = (await call('merchant1', 'post', '/api/orders', newOrder()).expect(201)).body;
      const takes = await Promise.all(['courier1', 'courier2'].map((c) => call(c, 'patch', `/api/orders/${o.id}/assign`)));
      assert.equal(takes.filter((r) => r.status === 200).length, 1);
      const { courierId } = await store.get('orders', o.id);
      const who = courierId === 'c1' ? 'courier1' : 'courier2';
      assert.equal((await store.list('couriers', { status: 'BUSY' })).filter((c) => ['c1', 'c2'].includes(c.id)).length, 1);
      await call(who, 'patch', `/api/orders/${o.id}/status`, { status: 'IN_DELIVERY' }).expect(200);
      const ends = await Promise.all([1, 2].map(() => call(who, 'patch', `/api/orders/${o.id}/status`, { status: 'DELIVERED' })));
      assert.equal(ends.filter((r) => r.status === 200).length, 1);
      assert.equal((await store.list('ledger', { orderId: o.id })).length, 1);
      const pays = await Promise.all([1, 2].map(() => call('admin', 'post', `/api/couriers/${courierId}/settlements`, { receivedAmount: 125 })));
      assert.deepEqual(pays.map((r) => r.status).sort(), [201, 409]);
    }
    assert.equal((await call('admin', 'get', '/api/ledger/summary').expect(200)).body.balanced, true);
  } finally {
    await store.close();
  }
});
