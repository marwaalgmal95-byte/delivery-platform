// Single source of truth for statuses. Every screen must use these exact strings.
export const ORDER_STATUS = Object.freeze({
  CREATED: 'CREATED',
  ASSIGNED: 'ASSIGNED',
  IN_DELIVERY: 'IN_DELIVERY',
  DELIVERED: 'DELIVERED',
  CANCELLED: 'CANCELLED',
  DELAYED: 'DELAYED',
});

export const COURIER_STATUS = Object.freeze({
  AVAILABLE: 'AVAILABLE',
  BUSY: 'BUSY',
  OFFLINE: 'OFFLINE',
});

// Allowed transitions via PATCH /api/orders/:id/status.
// CREATED -> ASSIGNED happens only through PATCH /api/orders/:id/assign.
// ASSIGNED -> CREATED means the courier rejected/released the order.
export const TRANSITIONS = Object.freeze({
  CREATED: ['CANCELLED'],
  ASSIGNED: ['IN_DELIVERY', 'CREATED', 'CANCELLED'],
  IN_DELIVERY: ['DELIVERED', 'DELAYED', 'CANCELLED'],
  DELAYED: ['IN_DELIVERY', 'DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
});

export function canTransition(from, to) {
  return (TRANSITIONS[from] || []).includes(to);
}
