// Automatic dispatch and the one safe way to give an order to a courier.
import { config } from './config.js';
import { conflict } from './errors.js';
import { ORDER_STATUS as S, COURIER_STATUS as C } from './constants.js';
import { cashByCourier } from './ledger.js';

const rad = (d) => (d * Math.PI) / 180;
export function haversineKm(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// Nearest first. Every courier left out comes back with the reason.
export async function rankCouriers(store, order) {
  const merchant = await store.get('merchants', order.merchantId);
  if (!merchant?.location) throw conflict('Set the merchant location first', null, 'PICKUP_LOCATION_MISSING');
  const cash = await cashByCourier(store);
  const oldest = new Date(Date.now() - config.maxLocationAgeSeconds * 1000).toISOString();
  const candidates = [];
  const excluded = [];
  for (const c of await store.list('couriers')) {
    const reason = c.status !== C.AVAILABLE ? c.status
      : !c.location || !c.locationUpdatedAt || c.locationUpdatedAt < oldest ? 'STALE_LOCATION'
        : (cash[c.id] || 0) >= config.maxCashOnHand ? 'CASH_LIMIT_REACHED'
          : order.dispatch?.rejectedBy.includes(c.id) ? 'REJECTED_BEFORE' : null;
    if (reason) excluded.push({ courierId: c.id, reason });
    else candidates.push({ courierId: c.id, name: c.name, distanceKm: Math.round(haversineKm(c.location, merchant.location) * 100) / 100 });
  }
  candidates.sort((a, b) => a.distanceKm - b.distanceKm);
  return { candidates, excluded };
}

// Locks the courier, then the order. Each step only succeeds if the record is still free,
// so one order can never go to two couriers and one courier can never get two orders.
export async function assignOrder(store, order, courier, by, dispatch) {
  const t = new Date().toISOString();
  const locked = await store.updateWhere('couriers', courier.id, { status: C.AVAILABLE }, { status: C.BUSY, updatedAt: t });
  if (!locked) throw conflict('Courier was just taken', null, 'COURIER_UNAVAILABLE');
  const release = () => store.update('couriers', courier.id, { status: C.AVAILABLE, updatedAt: t });
  let updated;
  try {
    updated = await store.updateWhere('orders', order.id, { status: S.CREATED, version: order.version }, {
      status: S.ASSIGNED, courierId: courier.id, updatedAt: t, version: (order.version || 0) + 1,
      dispatch: dispatch || { attempts: 0, rejectedBy: [], ...order.dispatch, escalatedAt: null },
      history: [...order.history, { status: S.ASSIGNED, at: t, by, note: `Assigned to ${courier.name}` }],
    });
  } catch (e) {
    await release();
    throw e;
  }
  if (!updated) {
    await release();
    throw conflict('Another courier already took this order', null, 'ORDER_TAKEN');
  }
  return updated;
}
