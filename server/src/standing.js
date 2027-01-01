// Merchant points («نقاط التاجر»). Every merchant starts at 100 and can never go above 100.
// − A customer complaint that operations decided was the merchant's fault takes points off, by category.
// + A 4 or 5 star customer rating gives points back, up to 100.
// At 60 or less the merchant is warned. At 50 or less the account is suspended for 3 days (no new orders).
// After a suspension the merchant is on probation until back above 60: one more merchant-fault complaint
// in that time, or dropping to 50 a second time, closes the account for good.
//
// Operations can lift a suspension or a closure (kind 'reset'): the merchant comes back just above the warning line, with a clean slate.
//
// Apart from those resets nothing is stored: the standing is replayed from the complaints and ratings each time, so it is
// always in step with what operations decided and needs no migration.
import { MERCHANT_POINTS as P } from './constants.js';

const DAY = 86400000;
const addDays = (iso, d) => new Date(Date.parse(iso) + d * DAY).toISOString();
export const complaintPoints = (category) => P.byCategory[category] ?? P.otherCategory;

// events: [{ at, kind: 'complaint', category, orderId } | { at, kind: 'rating', stars, orderId }]
export function replayStanding(events, now = new Date().toISOString()) {
  let points = P.start;
  let level = 'GOOD'; // GOOD | SUSPENDED | PROBATION | BANNED (WARNING is GOOD at warnAt or less)
  let suspendedUntil = null;
  let suspensions = 0;
  let bannedAt = null;
  const history = [];

  const endSuspension = (at) => {
    if (level === 'SUSPENDED' && at >= suspendedUntil) level = points > P.warnAt ? 'GOOD' : 'PROBATION';
  };

  for (const e of [...events].sort((a, b) => a.at.localeCompare(b.at))) {
    endSuspension(e.at);
    if (e.kind === 'reset') {
      const before = points;
      points = Math.max(points, P.warnAt + 1);
      level = 'GOOD'; suspensions = 0; suspendedUntil = null; bannedAt = null;
      history.push({ at: e.at, kind: 'reset', delta: points - before, change: points - before, points, outcome: 'REINSTATED' });
      continue;
    }
    if (level === 'BANNED') continue; // only operations can reopen it
    const delta = e.kind === 'complaint' ? -complaintPoints(e.category) : (P.rating[e.stars] || 0);
    if (!delta) continue;
    const before = points;
    points = Math.min(P.max, Math.max(0, points + delta));
    let outcome = null;
    if (delta < 0) {
      if (level === 'PROBATION' || (level === 'GOOD' && points <= P.suspendAt && suspensions > 0)) { level = 'BANNED'; bannedAt = e.at; outcome = 'BANNED'; }
      else if (level === 'GOOD' && points <= P.suspendAt) { level = 'SUSPENDED'; suspensions += 1; suspendedUntil = addDays(e.at, P.suspendDays); outcome = 'SUSPENDED'; }
    } else if (level === 'PROBATION' && points > P.warnAt) { level = 'GOOD'; outcome = 'PROBATION_OVER'; }
    history.push({ at: e.at, kind: e.kind, orderId: e.orderId, category: e.category, stars: e.stars, delta, change: points - before, points, outcome });
  }
  endSuspension(now);

  return {
    points, max: P.max, warnAt: P.warnAt, suspendAt: P.suspendAt, suspendDays: P.suspendDays,
    level: level === 'GOOD' && points <= P.warnAt ? 'WARNING' : level,
    canCreateOrders: level !== 'SUSPENDED' && level !== 'BANNED',
    suspendedUntil: level === 'SUSPENDED' ? suspendedUntil : null, suspensions, bannedAt,
    rules: { byCategory: P.byCategory, otherCategory: P.otherCategory, rating: P.rating },
    history: history.reverse(),
  };
}

// Complaints count from the moment operations decided them (updatedAt), ratings from when they were given.
export async function merchantStanding(store, merchantId, now) {
  const orders = await store.list('orders', { merchantId });
  const ids = new Set(orders.map((o) => o.id));
  const complaints = (await store.list('complaints', { status: 'RESOLVED', fault: 'merchant', fromRole: 'customer' }))
    .filter((c) => ids.has(c.orderId))
    .map((c) => ({ at: c.updatedAt, kind: 'complaint', category: c.category, orderId: c.orderId }));
  const ratings = (await store.list('ratings', { merchantId }))
    .map((r) => ({ at: r.createdAt, kind: 'rating', stars: r.stars, orderId: r.orderId }));
  const resets = ((await store.get('merchants', merchantId))?.standingResets || []).map((x) => ({ at: x.at, kind: 'reset' }));
  return replayStanding([...complaints, ...ratings, ...resets], now);
}
