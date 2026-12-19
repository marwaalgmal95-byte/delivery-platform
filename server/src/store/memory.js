// In-memory store: lets every member run the API without a database.
import * as seed from '../seed-data.js';

const clone = (x) => structuredClone(x);

export function createMemoryStore() {
  let merchants, couriers, orders;

  function reset() {
    const now = new Date().toISOString();
    merchants = clone(seed.merchants);
    couriers = clone(seed.couriers).map((c) => ({ ...c, updatedAt: now }));
    orders = clone(seed.orders).map((o) => ({
      ...o, status: 'CREATED', courierId: null,
      history: [{ status: 'CREATED', at: now, note: 'Seeded' }],
      createdAt: now, updatedAt: now,
    }));
  }
  reset();

  const match = (item, filter) =>
    Object.entries(filter).every(([k, v]) => v === undefined || item[k] === v);

  return {
    kind: 'memory',
    async connect() {},
    async reset() { reset(); },
    async listOrders(filter = {}) {
      return clone(orders.filter((o) => match(o, filter)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    },
    async getOrder(id) { const o = orders.find((x) => x.id === id); return o ? clone(o) : null; },
    async createOrder(order) { orders.push(clone(order)); return clone(order); },
    async updateOrder(id, patch) {
      const i = orders.findIndex((x) => x.id === id);
      if (i < 0) return null;
      orders[i] = { ...orders[i], ...clone(patch) };
      return clone(orders[i]);
    },
    async listCouriers(filter = {}) { return clone(couriers.filter((c) => match(c, filter))); },
    async getCourier(id) { const c = couriers.find((x) => x.id === id); return c ? clone(c) : null; },
    async updateCourier(id, patch) {
      const i = couriers.findIndex((x) => x.id === id);
      if (i < 0) return null;
      couriers[i] = { ...couriers[i], ...clone(patch) };
      return clone(couriers[i]);
    },
    async listMerchants() { return clone(merchants); },
    async getMerchant(id) { const m = merchants.find((x) => x.id === id); return m ? clone(m) : null; },
  };
}
