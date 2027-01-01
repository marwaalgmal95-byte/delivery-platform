import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replayStanding } from '../src/standing.js';
import { setup, newOrder } from './helpers.js';

const day = (d, h = 0) => new Date(Date.UTC(2027, 0, d, h)).toISOString();
const complaint = (at, category) => ({ at, kind: 'complaint', category, orderId: 'o' });
const rating = (at, stars) => ({ at, kind: 'rating', stars, orderId: 'o' });

test('points: starts at 100, categories take their own points, ratings never go above 100', () => {
  assert.equal(replayStanding([]).points, 100);
  assert.equal(replayStanding([rating(day(1), 5)]).points, 100);
  const s = replayStanding([complaint(day(1), 'PREP_DELAY'), complaint(day(2), 'WRONG_ITEM'), complaint(day(3), 'MISSING_ITEMS'), rating(day(4), 5), rating(day(5), 4)]);
  assert.equal(s.points, 100 - 5 - 10 - 15 + 2 + 1);
  assert.equal(s.level, 'GOOD');
  assert.equal(s.history[0].change, 1); // newest first
  assert.equal(replayStanding([complaint(day(1), 'OTHER')]).points, 90);
});

test('points: warning at 60, 3-day suspension at 50, then probation', () => {
  const to60 = [complaint(day(1), 'BAD_TASTE'), complaint(day(1, 1), 'BAD_TASTE')];
  assert.equal(replayStanding(to60, day(2)).level, 'WARNING');
  const to50 = [...to60, complaint(day(1, 2), 'WRONG_ITEM')];
  const s = replayStanding(to50, day(2));
  assert.equal(s.level, 'SUSPENDED');
  assert.equal(s.canCreateOrders, false);
  assert.equal(s.suspendedUntil, day(4, 2));
  assert.equal(replayStanding(to50, day(5)).level, 'PROBATION');
  assert.equal(replayStanding(to50, day(5)).canCreateOrders, true);
});

test('points: a complaint on probation closes the account; enough good ratings end probation', () => {
  const to50 = [complaint(day(1), 'BAD_TASTE'), complaint(day(1, 1), 'BAD_TASTE'), complaint(day(1, 2), 'WRONG_ITEM')];
  const banned = replayStanding([...to50, complaint(day(6), 'PREP_DELAY')], day(7));
  assert.equal(banned.level, 'BANNED');
  assert.equal(banned.canCreateOrders, false);
  const back = replayStanding([...to50, ...Array.from({ length: 6 }, (_, i) => rating(day(6, i), 5))], day(7));
  assert.equal(back.points, 62);
  assert.equal(back.level, 'GOOD');
  // Back to 50 a second time: closed for good
  assert.equal(replayStanding([...to50, ...Array.from({ length: 6 }, (_, i) => rating(day(6, i), 5)), complaint(day(8), 'MISSING_ITEMS')], day(9)).level, 'BANNED');
});

test('points: a suspended merchant cannot create orders; /me and /me/feedback show the standing', async () => {
  const { store, as } = await setup();
  const mine = await store.list('orders', { merchantId: 'm1' });
  const t = new Date(Date.now() - 60000).toISOString();
  for (const [i, category] of ['BAD_TASTE', 'BAD_TASTE', 'WRONG_ITEM'].entries()) {
    await store.insert('complaints', { id: `cmp-t${i}`, orderId: mine[0].id, fromRole: 'customer', category, message: 'x', status: 'RESOLVED', fault: 'merchant', createdAt: t, updatedAt: t });
  }
  const me = (await as('m1').get('/api/merchants/me').expect(200)).body;
  assert.equal(me.standing.points, 50);
  assert.equal(me.standing.level, 'SUSPENDED');
  assert.equal((await as('m1').get('/api/merchants/me/feedback').expect(200)).body.standing.level, 'SUSPENDED');
  const r = await as('m1').post('/api/orders').send(newOrder()).expect(403);
  assert.equal(r.body.error.code, 'ACCOUNT_SUSPENDED');
  await as('m2').post('/api/orders').send(newOrder()).expect(201); // other merchants are not touched
});
