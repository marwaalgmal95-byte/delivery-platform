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
  // A courier already carrying a vehicle job is not free for a delivery order (see public.js for the other direction).
  const onVehicleJob = new Set((await store.list('vehicle_requests', { status: 'ASSIGNED' })).map((v) => v.courierId));
  const candidates = [];
  const excluded = [];
  for (const c of await store.list('couriers')) {
    const reason = c.governorate !== merchant.governorate ? 'OTHER_GOVERNORATE' : c.status !== C.AVAILABLE ? c.status
      : onVehicleJob.has(c.id) ? 'ON_VEHICLE_JOB'
      : !c.location || !c.locationUpdatedAt || c.locationUpdatedAt < oldest ? 'STALE_LOCATION'
        : order.paymentMethod !== 'CARD' && (cash[c.id] || 0) >= config.maxCashOnHand ? 'CASH_LIMIT_REACHED' // card orders add no cash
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
      dispatch: dispatch || { attempts: 0, rejectedBy: [], ...order.dispatch, escalatedAt: null, respondBy: null },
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

// Flat fee for the first kilometres, then a price per extra kilometre (straight line from the merchant).
export function quoteDelivery(merchant, location) {
  if (!merchant?.location || !location) return { distanceKm: null, deliveryFee: config.defaultDeliveryFee };
  const km = haversineKm(merchant.location, location);
  return { distanceKm: Math.round(km * 10) / 10, deliveryFee: config.defaultDeliveryFee + Math.ceil(Math.max(0, km - config.deliveryIncludedKm)) * config.deliveryFeePerKm };
}

// Offers the order to the nearest courier for `acceptSeconds`. Returns { order: null } when it was escalated instead.
export async function autoDispatch(store, order) {
  const d = order.dispatch || { attempts: 0, rejectedBy: [], escalatedAt: null };
  const { candidates, excluded } = await rankCouriers(store, order);
  if (d.attempts < config.maxDispatchAttempts) {
    for (const { courierId } of candidates) {
      try {
        const respondBy = new Date(Date.now() + config.acceptSeconds * 1000).toISOString();
        const courier = await store.get('couriers', courierId);
        return { excluded, order: await assignOrder(store, order, courier, 'system', { ...d, attempts: d.attempts + 1, escalatedAt: null, respondBy }) };
      } catch (e) {
        if (e.code !== 'COURIER_UNAVAILABLE') throw e; // that courier was just taken: try the next one
      }
    }
  }
  const t = new Date().toISOString();
  await store.updateWhere('orders', order.id, { status: S.CREATED, version: order.version }, {
    dispatch: { ...d, respondBy: null, escalatedAt: d.escalatedAt || t }, version: (order.version || 0) + 1, updatedAt: t,
  });
  return { order: null, excluded };
}

// Takes back offers nobody answered in time and offers them to the next courier. Runs every few seconds.
export async function expireOffers(store) {
  const t = new Date().toISOString();
  for (const o of await store.list('orders', { status: S.ASSIGNED })) {
    if (!o.dispatch?.respondBy || o.dispatch.respondBy > t) continue;
    const back = await store.updateWhere('orders', o.id, { status: S.ASSIGNED, version: o.version }, {
      status: S.CREATED, courierId: null, version: (o.version || 0) + 1, updatedAt: t,
      dispatch: { ...o.dispatch, respondBy: null, rejectedBy: [...new Set([...o.dispatch.rejectedBy, o.courierId])] },
      history: [...o.history, { status: S.CREATED, at: t, by: 'system', note: 'No answer from the courier in time' }],
    });
    if (!back) continue; // confirmed at the last moment
    await store.update('couriers', o.courierId, { status: C.AVAILABLE, updatedAt: t });
    try {
      await autoDispatch(store, back);
    } catch (e) {
      if (!e.status) throw e; // someone else took it meanwhile
    }
  }
}
