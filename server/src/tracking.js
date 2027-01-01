// Public tracking links and the customer's delivery code.
import { createHmac, randomBytes } from 'node:crypto';
import { config } from './config.js';

export const newTrackingToken = () => randomBytes(16).toString('hex');

// Orders are found by their secret token. Only old orders that never had one can be opened by id.
export async function findTracked(store, key) {
  let o = await store.findOne('orders', { trackingToken: key });
  if (!o) {
    o = await store.get('orders', key);
    if (o?.trackingToken) return null;
  }
  return o && o.trackingExpiresAt && o.trackingExpiresAt < new Date().toISOString() ? null : o;
}

// Computed from the server secret, so the code is never stored anywhere.
export const deliveryCode = (orderId) => String(createHmac('sha256', config.jwtSecret).update(`delivery:${orderId}`).digest().readUInt32BE(0) % 10000).padStart(4, '0');

// A vehicle job is opened the same way: by its own secret token, never by the request id.
export async function findTrackedVehicle(store, token) {
  if (!token) return null;
  const v = await store.findOne('vehicle_requests', { trackingToken: token });
  if (!v) return null;
  return v.trackingExpiresAt && v.trackingExpiresAt < new Date().toISOString() ? null : v;
}
