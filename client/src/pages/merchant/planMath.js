// OWNER: Member 1 — Merchant. Numbers for /pricing, worked out from the merchant's own orders.

// Start of the current month, the way the server counts the monthly quota.
const monthStart = (now) => { const d = new Date(now); return new Date(d.getFullYear(), d.getMonth(), 1).toISOString(); };

export const thisMonth = (orders, now) => { const since = monthStart(now); return orders.filter((o) => o.createdAt >= since); };

// Returns this month, split by whose fault they were. Operations set `returnFault`; until they do, a return is
// "not decided" and counts toward the plan. Only courier returns are left out (merchantUsage on the server).
export function returnsSplit(orders, now) {
  const returned = thisMonth(orders, now).filter((o) => o.status === 'RETURNED');
  const product = returned.filter((o) => o.returnFault === 'merchant').length;
  const courier = returned.filter((o) => o.returnFault === 'courier').length;
  const customer = returned.filter((o) => o.returnFault === 'customer').length;
  return { total: returned.length, product, courier, customer, undecided: returned.length - product - courier - customer, tracked: returned.some((o) => o.returnFault) };
}

// Monthly volume and average order value from the last 30 days, for the cost estimate.
export function orderVolume(orders, now) {
  const since = new Date(new Date(now).getTime() - 30 * 86400000).toISOString();
  const recent = orders.filter((o) => o.createdAt >= since && o.status !== 'CANCELLED');
  const amounts = recent.map((o) => Number(o.amount) || 0);
  const avg = amounts.length ? amounts.reduce((s, a) => s + a, 0) / amounts.length : 0;
  return { count: recent.length, avg };
}

// What a plan would cost a month at this volume: subscription + commission on delivered goods.
export function monthlyCost(plan, volume, couriers = 1) {
  const base = plan.id === 'FLEET' ? plan.price * couriers : plan.price;
  const commission = (plan.commissionPct / 100) * volume.avg * volume.count;
  const fits = plan.monthlyOrderLimit === null || volume.count <= plan.monthlyOrderLimit;
  return { base, commission, total: base + commission, fits };
}
