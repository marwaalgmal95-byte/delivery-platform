// Runs in its own process, so the flag does not leak into the other tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.REQUIRE_DELIVERY_CODE = 'true';
const { setup, newOrder } = await import('./helpers.js');

test('delivery code: customer sees it, courier needs it, five wrong tries lock it', async () => {
  const { as, anon } = await setup();
  const start = async () => {
    const o = (await as('m1').post('/api/orders').send(newOrder()).expect(201)).body;
    await as('c1').patch(`/api/orders/${o.id}/assign`).expect(200);
    await as('c1').patch(`/api/orders/${o.id}/status`).send({ status: 'IN_DELIVERY' }).expect(200);
    return { o, code: (await anon.get(`/api${o.trackingPath}`).expect(200)).body.deliveryCode };
  };
  const done = (o, code, who = 'c1') => as(who).patch(`/api/orders/${o.id}/status`).send({ status: 'DELIVERED', code });
  const a = await start();
  assert.match(a.code, /^\d{4}$/);
  assert.ok((await done(a.o).expect(400)).body.error.details.code);
  await done(a.o, a.code).expect(200);
  assert.equal((await anon.get(`/api${a.o.trackingPath}`).expect(200)).body.deliveryCode, null);
  const b = await start();
  const wrong = b.code === '0000' ? '1111' : '0000';
  for (let i = 0; i < 5; i++) await done(b.o, wrong).expect(400);
  assert.equal((await done(b.o, b.code).expect(409)).body.error.code, 'CODE_LOCKED');
  await done(b.o, undefined, 'admin').expect(200);
});
