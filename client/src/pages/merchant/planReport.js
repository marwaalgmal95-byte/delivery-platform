// OWNER: Member 1 — Merchant. "Is my plan right for me?" worked out from the merchant's own orders.
// Volume = the larger of the last 30 days and this month's pace (once 5 days of the month have passed),
// so a busy month is not hidden by a quiet one before it. Cost = subscription + commission (planMath.js).
import { monthlyCost, orderVolume } from './planMath.js';

const MERCHANT_PLANS = ['STARTER', 'GROWTH', 'BUSINESS']; // FLEET is a different product (dedicated couriers)
const ROOM = 0.8; // suggest a smaller plan only if the volume uses at most 80% of its limit
const NEAR = 0.85; // warn when the volume reaches 85% of the current limit
const MIN_ORDERS = 5; // below this there is too little to judge by

const startOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1);

// Orders per calendar month (not cancelled), this month and the ones before it, oldest first.
export function lastMonths(orders, now, n = 3) {
  const d = new Date(now);
  return Array.from({ length: n }, (_, i) => {
    const from = new Date(d.getFullYear(), d.getMonth() - (n - 1 - i), 1);
    const to = new Date(from.getFullYear(), from.getMonth() + 1, 1);
    const count = orders.filter((o) => o.status !== 'CANCELLED' && o.createdAt >= from.toISOString() && o.createdAt < to.toISOString()).length;
    return { from: from.toISOString(), count, current: i === n - 1 };
  });
}

export function planReport({ plans, currentId, orders, usedThisMonth, now }) {
  const d = new Date(now);
  const day = d.getDate();
  const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const last30 = orderVolume(orders, now);
  const projected = day >= 5 ? Math.round((usedThisMonth / day) * daysInMonth) : null;
  const expected = Math.max(last30.count, projected ?? 0);
  const volume = { count: expected, avg: last30.avg };

  const options = plans.filter((p) => MERCHANT_PLANS.includes(p.id)).map((p) => {
    const cost = monthlyCost(p, volume);
    return { plan: p, ...cost, use: p.monthlyOrderLimit ? expected / p.monthlyOrderLimit : 0 };
  });
  const current = options.find((o) => o.plan.id === currentId) || null;
  const fitting = options.filter((o) => o.fits).sort((a, b) => a.total - b.total);
  const cheapest = fitting[0] || null;
  const fleet = plans.find((p) => p.id === 'FLEET') || null;

  let verdict = 'OK';
  let target = null;
  if (!current) verdict = 'OTHER'; // e.g. on Fleet
  else if (expected < MIN_ORDERS && current.fits) verdict = 'NO_DATA'; // too little to judge by yet
  else if (!current.fits) {
    verdict = 'UP';
    target = fitting.find((o) => (o.plan.monthlyOrderLimit ?? Infinity) > current.plan.monthlyOrderLimit)?.plan || fleet;
  } else if (cheapest && cheapest.plan.id !== current.plan.id && cheapest.use <= ROOM && current.total - cheapest.total >= 1) {
    verdict = (cheapest.plan.monthlyOrderLimit ?? Infinity) < (current.plan.monthlyOrderLimit ?? Infinity) ? 'DOWN' : 'UP_SAVES';
    target = cheapest.plan;
  } else if (current.use >= NEAR) {
    verdict = 'NEAR';
    target = fitting.find((o) => (o.plan.monthlyOrderLimit ?? Infinity) > current.plan.monthlyOrderLimit)?.plan || null;
  }

  const saving = target && current ? current.total - (options.find((o) => o.plan.id === target.id)?.total ?? current.total) : 0;
  // The day this month's orders reach the limit at today's pace
  const limit = current?.plan.monthlyOrderLimit;
  const perDay = day ? usedThisMonth / day : 0;
  const runsOutDay = limit && perDay > 0 && projected !== null && projected > limit
    ? Math.min(daysInMonth, Math.max(day, Math.ceil(limit / perDay))) : null;

  return {
    used: limit ? usedThisMonth >= limit : false,
    verdict, target, saving, current, options, cheapest: cheapest?.plan || null,
    last30, projected, expected, usedThisMonth, day, daysInMonth, runsOutDay,
    perOrder: current && expected ? current.total / expected : null,
    months: lastMonths(orders, now, 6), monthStart: startOfMonth(d).toISOString(),
  };
}
