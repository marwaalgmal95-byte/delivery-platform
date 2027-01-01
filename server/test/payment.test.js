import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courierCash, merchantBalance } from '../src/ledger.js';
import { setup, newOrder } from './helpers.js';

async function deliver(as, id) {
  await as('c1').patch(`/api/orders/${id}/assign`).send({}).expect(200);
  await as('c1').patch(`/api/orders/${id}/status`).send({ status: 'IN_DELIVERY' }).expect(200);
  return (await as('c1').patch(`/api/orders/${id}/status`).send({ status: 'DELIVERED' }).expect(200)).body;
}

test('payment: cash is the default and the courier collects order + delivery', async () => {
  const { as, store } = await setup();
  const before = await courierCash(store, 'c1');
  const o = (await as('m1').post('/api/orders').send(newOrder({ amount: 200 })).expect(201)).body;
  assert.equal(o.paymentMethod, 'CASH');
  assert.equal(o.collectOnDelivery, 200 + o.deliveryFee);
  assert.equal(o.paidAt, null);
  await deliver(as, o.id);
  assert.equal(await courierCash(store, 'c1'), before + 200 + o.deliveryFee);
});

test('payment: a card order is paid already, the courier collects nothing, the merchant is still owed', async () => {
  const { as, store } = await setup();
  const before = await courierCash(store, 'c1');
  const due = (await merchantBalance(store, 'm1')).due;
  const o = (await as('m1').post('/api/orders').send(newOrder({ amount: 200, paymentMethod: 'CARD' })).expect(201)).body;
  assert.equal(o.paymentMethod, 'CARD');
  assert.equal(o.collectOnDelivery, 0);
  assert.ok(o.paidAt);
  const done = await deliver(as, o.id);
  assert.equal(await courierCash(store, 'c1'), before, 'no cash in the courier\'s hand');
  assert.equal((await merchantBalance(store, 'm1')).due, due + 200 - done.fees.merchantCommission);
  await as('m1').post('/api/orders').send(newOrder({ paymentMethod: 'BITCOIN' })).expect(400);
});
