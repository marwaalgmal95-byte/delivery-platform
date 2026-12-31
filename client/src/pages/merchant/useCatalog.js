// OWNER: Member 1 — Merchant. The merchant's product list (name + price) for the new-order form.
// The API has no products yet, so the list lives in this browser (localStorage), one per merchant.
// A merchant with no list gets a few examples to edit or delete.
import { useEffect, useState } from 'react';

const EXAMPLES = [
  { name: 'وجبة فراخ', price: 120 },
  { name: 'ساندوتش شاورما', price: 65 },
  { name: 'بيتزا وسط', price: 140 },
  { name: 'عصير فريش', price: 35 },
];

const keyFor = (merchantId) => `masar.catalog.${merchantId}`;
const newId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function load(merchantId) {
  try {
    const saved = JSON.parse(localStorage.getItem(keyFor(merchantId)));
    if (Array.isArray(saved)) return saved;
  } catch { /* broken or blocked storage: start from the examples */ }
  return EXAMPLES.map((p) => ({ ...p, id: newId() }));
}

export function useCatalog(merchantId) {
  const [state, setState] = useState({ owner: null, items: [] });

  // Load once the merchant is known, and again if another merchant signs in.
  if (merchantId && state.owner !== merchantId) setState({ owner: merchantId, items: load(merchantId) });

  useEffect(() => {
    if (!state.owner) return;
    try { localStorage.setItem(keyFor(state.owner), JSON.stringify(state.items)); } catch { /* storage full or blocked */ }
  }, [state]);

  const update = (fn) => setState((s) => ({ ...s, items: fn(s.items) }));
  return {
    items: state.items,
    add: (name, price) => update((list) => [...list, { id: newId(), name, price }]),
    remove: (id) => update((list) => list.filter((p) => p.id !== id)),
  };
}
