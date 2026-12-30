// OWNER: Member 1 — Merchant. The couriers who carried this merchant's orders, by name.
// Orders only carry `courierId`, and the couriers list is admin-only, so the name comes from each
// courier's newest order tracking link (GET /track/:token → courier.name), once per courier.
// → [{ id, name, vehicleType, orders: [newest first] }]
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../shared/api.js';

const tokenOf = (order) => order.trackingPath?.split('/').filter(Boolean).pop();

export function useOrderCouriers(orders) {
  const [names, setNames] = useState({}); // courierId → { name, vehicleType } ({} when unknown)
  const asked = useRef(new Set()); // each courier is looked up once

  const groups = useMemo(() => {
    const byId = new Map();
    const newest = [...orders].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    for (const o of newest) {
      if (!o.courierId) continue;
      if (!byId.has(o.courierId)) byId.set(o.courierId, []);
      byId.get(o.courierId).push(o);
    }
    return byId;
  }, [orders]);

  useEffect(() => {
    for (const [id, list] of groups) {
      if (asked.current.has(id)) continue;
      asked.current.add(id);
      const done = (info) => setNames((n) => ({ ...n, [id]: info }));
      const token = tokenOf(list[0]);
      const lookup = token ? api.track(token).then((t) => t.courier || {}) : Promise.resolve({});
      lookup.catch(() => ({})).then(done); // expired link: no name, the id is shown instead
    }
  }, [groups]);

  return [...groups].map(([id, list]) => ({
    id,
    name: names[id]?.name || `مندوب (${id})`,
    vehicleType: names[id]?.vehicleType,
    loading: !(id in names),
    orders: list,
  }));
}
