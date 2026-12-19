import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';

// Loads orders with loading/error state and optional polling (ms).
export function useOrders(filter = {}, pollMs = 0) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const key = JSON.stringify(filter);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      setOrders(await api.listOrders(JSON.parse(key)));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [key]);

  useEffect(() => {
    refresh();
    if (!pollMs) return undefined;
    const t = setInterval(refresh, pollMs);
    return () => clearInterval(t);
  }, [refresh, pollMs]);

  return { orders, loading, error, refresh };
}
