// OWNER: Member 2 — Courier App (branch: feature/courier-app)
// Starter page: shows available (CREATED) orders.
// TODO (Member 2): Accept button -> api.acceptOrder(id); RETURNED needs a reason note.
//                  IN_DELIVERY / DELIVERED buttons -> api.updateStatus(id, status).
import { useOrders } from '../../shared/useOrders.js';
import StatusBadge from '../../shared/StatusBadge.jsx';

export default function CourierApp() {
  const { orders, loading, error, refresh } = useOrders({ scope: 'available' });

  return (
    <section>
      <h1>Courier App</h1>
      <p className="hint">Demo courier: c1 (Ahmed Ali)</p>
      <button onClick={refresh}>Refresh</button>
      {loading && <p>Loading…</p>}
      {error && <p className="error">{error}</p>}
      {!loading && !orders.length && <p>No available orders.</p>}
      <div className="cards">
        {orders.map((o) => (
          <div className="card" key={o.id}>
            <div><strong>{o.id}</strong> <StatusBadge status={o.status} /></div>
            <div>{o.address}</div>
            <div>{o.amount} SAR</div>
            <button disabled title="TODO Member 2">Accept</button>
          </div>
        ))}
      </div>
    </section>
  );
}
