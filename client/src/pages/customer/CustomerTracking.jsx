// OWNER: Member 3 — Customer Tracking (branch: feature/customer-tracking)
// Route: /track/:orderId. Starter page loads one order.
// TODO (Member 3): status timeline from order.history, auto refresh every 30s, map.
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../../shared/api.js';
import StatusBadge from '../../shared/StatusBadge.jsx';

export default function CustomerTracking() {
  const { orderId } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.getOrder(orderId)
      .then(setOrder)
      .catch((e) => setError(e.status === 404 ? 'Order not found' : e.message));
  }, [orderId]);

  if (error) return <p className="error">{error}</p>;
  if (!order) return <p>Loading…</p>;

  return (
    <section>
      <h1>Track order {order.id}</h1>
      <p>{order.customerName} — {order.address} — {order.amount} SAR</p>
      <StatusBadge status={order.status} />
    </section>
  );
}
