// OWNER: Member 1 — Merchant Dashboard (branch: feature/merchant-dashboard)
// Starter page: lists orders. TODO (Member 1): build the create-order form -> api.createOrder().
import { useOrders } from '../../shared/useOrders.js';
import StatusBadge from '../../shared/StatusBadge.jsx';

export default function MerchantDashboard() {
  const merchantId = undefined; // the API scopes orders to the signed-in merchant
  const { orders, loading, error, refresh } = useOrders({ merchantId });

  return (
    <section>
      <h1>Merchant Dashboard</h1>
      <p className="hint">TODO: Create-order form (customerName, customerPhone, customerPhoneAlt, address, amount, location).</p>
      <button onClick={refresh}>Refresh</button>
      {loading && <p>Loading…</p>}
      {error && <p className="error">{error}</p>}
      <ul className="list">
        {orders.map((o) => (
          <li key={o.id}>
            <strong>{o.id}</strong> — {o.customerName} — {o.amount} SAR <StatusBadge status={o.status} />
          </li>
        ))}
      </ul>
    </section>
  );
}
