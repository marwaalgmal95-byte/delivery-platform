// OWNER: Member 1 — Merchant. The plans (public) and, for a signed-in merchant, their account
// with subscription + usage. /pricing is also open to visitors, so the account part is optional.
import { useCallback, useEffect, useState } from 'react';
import { api, session } from '../../shared/api.js';

export function usePlans() {
  const isMerchant = session.user?.role === 'merchant';
  const [plans, setPlans] = useState([]);
  const [merchant, setMerchant] = useState(null);
  const [orders, setOrders] = useState([]); // for this month's returns and the cost estimate
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const [p, m, o] = await Promise.all([
        api.plans(),
        isMerchant ? api.myMerchant() : null,
        isMerchant ? api.listOrders({}).catch(() => []) : [],
      ]);
      setPlans(p);
      setMerchant(m);
      setOrders(o);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [isMerchant]);

  useEffect(() => { refresh(); }, [refresh]);

  return { plans, merchant, orders, isMerchant, currentPlanId: merchant?.subscription?.planId ?? null, loading, error, refresh };
}
