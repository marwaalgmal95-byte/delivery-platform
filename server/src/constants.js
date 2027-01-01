// Single source of truth for every enum the four apps share.
// Change these only through the Team Leader and update docs/API.md in the same PR.

export const ROLES = Object.freeze({ ADMIN: 'admin', MERCHANT: 'merchant', COURIER: 'courier' });

export const ORDER_STATUS = Object.freeze({
  CREATED: 'CREATED',
  ASSIGNED: 'ASSIGNED',
  IN_DELIVERY: 'IN_DELIVERY',
  DELAYED: 'DELAYED',
  DELIVERED: 'DELIVERED',
  RETURNED: 'RETURNED', // delivery failed, goods brought back to the merchant
  CANCELLED: 'CANCELLED',
});

export const COURIER_STATUS = Object.freeze({ AVAILABLE: 'AVAILABLE', BUSY: 'BUSY', OFFLINE: 'OFFLINE' });

// Allowed transitions via PATCH /api/orders/:id/status.
// CREATED -> ASSIGNED happens only through PATCH /api/orders/:id/assign.
// ASSIGNED -> CREATED means the courier released the order.
export const TRANSITIONS = Object.freeze({
  CREATED: ['CANCELLED'],
  ASSIGNED: ['IN_DELIVERY', 'CREATED', 'CANCELLED'],
  IN_DELIVERY: ['DELIVERED', 'DELAYED', 'RETURNED'],
  DELAYED: ['IN_DELIVERY', 'DELIVERED', 'RETURNED'],
  DELIVERED: [],
  RETURNED: [],
  CANCELLED: [],
});

export const canTransition = (from, to) => (TRANSITIONS[from] || []).includes(to);

// Who may move an order into a given status.
export const STATUS_ACTORS = Object.freeze({
  CREATED: ['courier', 'admin'],
  IN_DELIVERY: ['courier', 'admin'],
  DELAYED: ['courier', 'admin'],
  DELIVERED: ['courier', 'admin'],
  RETURNED: ['courier', 'admin'],
  CANCELLED: ['merchant', 'admin'],
});

// SaaS plans. Prices are monthly, in CURRENCY (config). Payment is simulated.
export const PLANS = Object.freeze([
  { id: 'STARTER', name: 'Starter', audience: 'merchant', price: 0, monthlyOrderLimit: 50, commissionPct: 5, features: ['50 orders / month', 'Live tracking link', 'Email support'] },
  { id: 'GROWTH', name: 'Growth', audience: 'merchant', price: 299, monthlyOrderLimit: 500, commissionPct: 3, features: ['500 orders / month', 'Reports', 'Email support'] },
  { id: 'BUSINESS', name: 'Business', audience: 'merchant', price: 799, monthlyOrderLimit: 1000, commissionPct: 2, features: ['1,000 orders / month', 'Live reports', 'Dedicated support'] },
  { id: 'FLEET', name: 'Fleet (couriers as a service)', audience: 'company', price: 1500, pricePer: 'dedicated courier', monthlyOrderLimit: null, commissionPct: 0, features: ['Dedicated couriers for your company', 'Monthly contract', 'Ops dashboard access'] },
]);
export const planById = (id) => PLANS.find((p) => p.id === id);

export const VEHICLE_TYPES = Object.freeze(['bicycle', 'motorcycle', 'car', 'quarter_truck', 'half_truck']);
// Base price + per-km estimate for on-demand vehicle requests.
export const VEHICLE_PRICING = Object.freeze({
  motorcycle: { base: 30, perKm: 4 }, car: { base: 60, perKm: 6 },
  quarter_truck: { base: 150, perKm: 10 }, half_truck: { base: 250, perKm: 14 },
});

export const APPLICATION_STATUS = Object.freeze(['PENDING', 'APPROVED', 'REJECTED']);
export const VEHICLE_REQUEST_STATUS = Object.freeze(['OPEN', 'ASSIGNED', 'COMPLETED', 'CANCELLED']);
export const COMPLAINT_STATUS = Object.freeze(['OPEN', 'IN_REVIEW', 'RESOLVED', 'REJECTED']);
// How the customer pays. CASH: the courier collects the order and the delivery fee.
// CARD: paid by card before delivery (simulated, like the plans), so the courier collects nothing.
export const PAYMENT_METHODS = Object.freeze(['CASH', 'CARD']);

// PREP_DELAY, MISSING_ITEMS and BAD_TASTE are about the merchant's own part (see MERCHANT_POINTS).
export const COMPLAINT_CATEGORIES = Object.freeze(['DELAY', 'DAMAGED', 'BEHAVIOUR', 'PAYMENT', 'WRONG_ITEM', 'OTHER', 'PREP_DELAY', 'MISSING_ITEMS', 'BAD_TASTE']);
// Merchant points (standing.js): points off per merchant-fault complaint, points back per good rating.
// A merchant-fault DELAY means the order was late leaving the shop, so it counts as PREP_DELAY.
export const MERCHANT_POINTS = Object.freeze({
  start: 100, max: 100, warnAt: 60, suspendAt: 50, suspendDays: 3,
  byCategory: Object.freeze({ PREP_DELAY: 5, DELAY: 5, WRONG_ITEM: 10, DAMAGED: 10, MISSING_ITEMS: 15, BAD_TASTE: 20 }),
  otherCategory: 10, // BEHAVIOUR, PAYMENT, OTHER
  rating: Object.freeze({ 5: 2, 4: 1 }),
});
// Whose fault a reviewed complaint was. Only 'merchant' lowers the merchant's rating.
export const COMPLAINT_FAULTS = Object.freeze(['merchant', 'courier', 'customer', 'platform']);

// Why an order came back, decided by operations. 'courier' returns are not counted in the merchant's plan.
export const RETURN_FAULTS = Object.freeze(['merchant', 'courier', 'customer']);

// Merchant ↔ operations messages.
export const SUPPORT_TYPES = Object.freeze(['COMPLAINT', 'ORDER', 'QUESTION']);
export const SUPPORT_STATUS = Object.freeze(['OPEN', 'ANSWERED', 'CLOSED']); // OPEN waits for operations
