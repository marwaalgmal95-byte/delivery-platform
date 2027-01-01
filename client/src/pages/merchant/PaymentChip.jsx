// OWNER: Member 1 — Merchant. Cash / card chip next to an order's amount (payment.js).
import { paymentOf } from './payment.js';

export default function PaymentChip({ order }) {
  const p = paymentOf(order);
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${p.tone}`}>
      <i className={`bi ${p.icon}`} aria-hidden="true" />{p.label}
    </span>
  );
}
