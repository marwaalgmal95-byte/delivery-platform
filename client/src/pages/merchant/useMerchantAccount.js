// OWNER: Member 1 — Merchant. Loads the signed-in merchant (plan + usage) and what the platform owes them.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../shared/api.js';

export function useMerchantAccount() {
  const [merchant, setMerchant] = useState(null);
  const [balance, setBalance] = useState(null);
  const [sla, setSla] = useState(35); // minutes from order to delivery, from GET /meta
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const [m, b, meta] = await Promise.all([api.myMerchant(), api.myBalance(), api.meta().catch(() => null)]);
      setMerchant(m);
      setBalance(b);
      if (meta?.slaMinutes) setSla(meta.slaMinutes);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const commissionPct = merchant?.plan?.commissionPct ?? null; // GET /merchants/me gives the whole plan
  return { merchant, balance, sla, commissionPct, loading, error, refresh };
}
