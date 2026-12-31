// OWNER: Member 1 — Merchant. The merchant's products, saved on the server (GET/POST/PATCH/DELETE /products).
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../shared/api.js';

export function useCatalog() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    try { setItems(await api.products()); setError(null); } catch (e) { setError(e.message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  // These throw on failure, so the form that called them can show why.
  const add = async (product) => { const p = await api.addProduct(product); setItems((l) => [...l, p]); };
  const update = async (id, fields) => { const p = await api.updateProduct(id, fields); setItems((l) => l.map((x) => (x.id === id ? p : x))); };
  const remove = async (id) => { await api.removeProduct(id); setItems((l) => l.filter((x) => x.id !== id)); };
  return { items, loading, error, refresh, add, update, remove };
}
