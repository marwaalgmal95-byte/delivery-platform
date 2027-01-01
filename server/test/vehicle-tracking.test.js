import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, newOrder } from './helpers.js';

const job = (extra = {}) => ({
  governorate: 'CAIRO', vehicleType: 'car', pickupAddress: 'مخزن المعادي', dropoffAddress: 'شبرا الخيمة',
  distanceKm: 10, scheduledAt: new Date(Date.now() + 86400000).toISOString(), cargoDescription: 'غسالة وكرتونة',
  contactName: 'هدى فتحي', contactPhone: '01011112222', ...extra,
});

test('vehicle request: the customer follows it by its own link and sees who took it', async () => {
  const { anon, as } = await setup();
  assert.equal((await anon.get('/api/vehicle-requests/pricing').expect(200)).body.commissionPct, 10);

  const v = (await anon.post('/api/vehicle-requests').send(job()).expect(201)).body;
  assert.equal(v.estimatedPrice, 120); // car: 60 base + 6 × 10 km
  assert.equal(v.commission, 12); // 10% of the estimate, stored on the request
  assert.equal(v.courierNet, 108);
  assert.match(v.trackingPath, /^\/vehicle\/track\/[0-9a-f]{32}$/);
  const token = v.trackingPath.split('/').pop();

  const open = (await anon.get(`/api/track/vehicle/${token}`).expect(200)).body;
  assert.equal(open.status, 'OPEN');
  assert.equal(open.courier, null);
  assert.equal(open.estimatedPrice, 120);
  assert.equal(open.contactPhone, undefined, 'the customer page never shows a phone number');
  assert.equal(open.commission, undefined, 'the commission stays between the platform and the courier');

  // The request id does not open the page: only the secret token does.
  await anon.get(`/api/track/vehicle/${v.id}`).expect(404);
  await anon.get('/api/track/vehicle/nothing-here').expect(404);

  await as('c2').patch(`/api/vehicle-requests/${v.id}/assign`).expect(200);
  const taken = (await anon.get(`/api/track/vehicle/${token}`).expect(200)).body;
  assert.equal(taken.status, 'ASSIGNED');
  assert.equal(taken.courier.name, 'عمر صالح');
  assert.equal(taken.courier.vehicleType, 'car');
  assert.equal(taken.courier.contactPhone, undefined);
  assert.ok(taken.assignedAt, 'the page can say when the courier took the job');

  await as('c2').patch(`/api/vehicle-requests/${v.id}/status`).send({ status: 'COMPLETED' }).expect(200);
  const done = (await anon.get(`/api/track/vehicle/${token}`).expect(200)).body;
  assert.equal(done.status, 'COMPLETED');
  assert.ok(done.closedAt);
});

test('couriers never receive the customer tracking link', async () => {
  const { anon, as } = await setup();
  const v = (await anon.post('/api/vehicle-requests').send(job()).expect(201)).body;
  const list = (await as('c2').get('/api/vehicle-requests').expect(200)).body;
  const seen = list.find((x) => x.id === v.id);
  assert.ok(seen);
  assert.equal(seen.trackingToken, undefined);
  assert.equal(seen.trackingPath, undefined);
});

test('a courier cannot carry a delivery order and a vehicle job at the same time', async () => {
  const { anon, as } = await setup();

  // A delivery order first: the courier cannot take a vehicle job on top of it.
  const o = (await as('m1').post('/api/orders').send(newOrder()).expect(201)).body;
  await as('c2').patch(`/api/orders/${o.id}/assign`).expect(200);
  const job1 = (await anon.post('/api/vehicle-requests').send(job()).expect(201)).body;
  const blocked = await as('c2').patch(`/api/vehicle-requests/${job1.id}/assign`).expect(409);
  assert.equal(blocked.body.error.code, 'COURIER_ON_DELIVERY');

  // The other way round: a vehicle job first, then no delivery order.
  const { anon: anon2, as: as2 } = await setup();
  const job2 = (await anon2.post('/api/vehicle-requests').send(job()).expect(201)).body;
  await as2('c2').patch(`/api/vehicle-requests/${job2.id}/assign`).expect(200);
  const o2 = (await as2('m1').post('/api/orders').send(newOrder()).expect(201)).body;
  const refused = await as2('c2').patch(`/api/orders/${o2.id}/assign`).expect(409);
  assert.equal(refused.body.error.code, 'COURIER_ON_VEHICLE_JOB');

  // Automatic dispatch leaves that courier out and says why.
  const candidates = (await as2('admin').get(`/api/orders/${o2.id}/candidates`).expect(200)).body;
  assert.ok(candidates.excluded.some((x) => x.courierId === 'c2' && x.reason === 'ON_VEHICLE_JOB'));
  assert.ok(!candidates.candidates.some((x) => x.courierId === 'c2'));

  // Releasing the job frees the courier again.
  await as2('c2').patch(`/api/vehicle-requests/${job2.id}/release`).expect(200);
  await as2('c2').patch(`/api/orders/${o2.id}/assign`).expect(200);
});
