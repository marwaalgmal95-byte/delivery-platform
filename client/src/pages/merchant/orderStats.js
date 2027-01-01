// OWNER: Member 1 — Merchant. Counting helpers for the dashboard cards and chart.
// "Today" means today in Cairo, because the API stores dates in UTC.
const cairoDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' });
const dayOf = (iso) => (iso ? cairoDay.format(new Date(iso)) : '');

export const isToday = (iso) => dayOf(iso) === cairoDay.format(new Date());

// When the order last entered a status, from its history.
export const enteredAt = (order, status) => [...(order.history || [])].reverse().find((h) => h.status === status)?.at;

// Orders per status: { CREATED: 3, DELIVERED: 5, ... }
export function countByStatus(orders) {
  const counts = {};
  for (const o of orders) counts[o.status] = (counts[o.status] || 0) + 1;
  return counts;
}

// The three order cards at the top of the dashboard.
export function dashboardNumbers(orders) {
  return {
    today: orders.filter((o) => isToday(o.createdAt)).length,
    onTheWay: orders.filter((o) => o.status === 'IN_DELIVERY').length,
    deliveredToday: orders.filter((o) => o.status === 'DELIVERED' && isToday(enteredAt(o, 'DELIVERED') || o.updatedAt)).length,
  };
}

// What the platform kept from the merchant's money: its commission on delivered orders
// (order.fees.merchantCommission, set by the server at the plan's %) and return fees.
// Delivered orders' value by how the customer paid. Both end up with the platform: cash through the
// courier (who transfers it to the platform), card straight away. Orders without paymentMethod were cash.
export function paymentSplit(orders) {
  const out = { cash: 0, card: 0 };
  for (const o of orders) if (o.status === 'DELIVERED') out[o.paymentMethod === 'CARD' ? 'card' : 'cash'] += Number(o.amount) || 0;
  return { cash: Math.round(out.cash * 100) / 100, card: Math.round(out.card * 100) / 100 };
}

export function platformCut(orders) {
  let commission = 0;
  let returnFees = 0;
  for (const o of orders) {
    if (o.status === 'DELIVERED' && o.fees) commission += Number(o.fees.merchantCommission) || 0;
    if (o.status === 'RETURNED') returnFees += Number(o.returnFee) || 0;
  }
  const round = (n) => Math.round(n * 100) / 100;
  return { commission: round(commission), returnFees: round(returnFees) };
}
