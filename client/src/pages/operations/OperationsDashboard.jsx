// OWNER: Member 4 — Operations Dashboard (branch: feature/operations-dashboard)
// Starter page: all orders table + stats.
// TODO (Member 4): filter by status, courier column, Leaflet map with markers.
import { useEffect, useState } from 'react';
import { api } from '../../shared/api.js';
import { useOrders } from '../../shared/useOrders.js';
import StatusBadge from '../../shared/StatusBadge.jsx';

export default function OperationsDashboard() {
  const { orders, loading, error, refresh } = useOrders({}, 30000);
  const [stats, setStats] = useState(null);

  useEffect(() => { api.stats().then(setStats).catch(() => {}); }, [orders]);

  return (
    <section>
      <h1>Operations Dashboard</h1>
      {stats && (
        <div className="stats">
          {Object.entries(stats.ordersByStatus).map(([s, n]) => (
            <div key={s}><StatusBadge status={s} /> {n}</div>
          ))}
        </div>
      )}
      <button onClick={refresh}>Refresh</button>
      {loading && <p>Loading…</p>}
      {error && <p className="error">{error}</p>}
      <table>
        <thead><tr><th>ID</th><th>Customer</th><th>Courier</th><th>Status</th><th>Updated</th></tr></thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id}>
              <td>{o.id}</td><td>{o.customerName}</td><td>{o.courierId || '—'}</td>
              <td><StatusBadge status={o.status} /></td><td>{new Date(o.updatedAt).toLocaleTimeString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="map-placeholder">Map goes here (Leaflet + OpenStreetMap)</div>
    </section>
  );
}
