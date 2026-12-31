// OWNER: Member 1 — Merchant. Status badge + timer line. For late, returned and cancelled orders
// the badge is a button: hover, focus or click shows the reason the courier or operations wrote.
import { useState } from 'react';
import StatusBadge from '../../shared/StatusBadge.jsx';
import { formatDate } from '../../shared/format.js';
import { problemReason, stageTiming } from './orderTiming.js';

const PROBLEM = new Set(['DELAYED', 'RETURNED', 'CANCELLED']);
const BY = { courier: 'المندوب', admin: 'العمليات', merchant: 'إنت', seed: 'النظام' };
const TONE = { muted: 'text-muted', warning: 'text-warning', danger: 'text-danger', success: 'text-success' };
const TITLE = { DELAYED: 'سبب التأخير', RETURNED: 'سبب الإرجاع', CANCELLED: 'سبب الإلغاء' };

// The table scrolls sideways, which would clip a normal absolute box, so the box is fixed to the screen
// under the badge (right-aligned, since the page is RTL).
function ReasonPopover({ order }) {
  const [pos, setPos] = useState(null); // { top, right } when open
  const open = !!pos;
  const r = problemReason(order);
  const id = `reason-${order.id}`;
  const show = (el) => {
    const b = el.getBoundingClientRect();
    setPos({ top: b.bottom + 6, right: Math.max(8, window.innerWidth - b.right) });
  };
  const hide = () => setPos(null);

  return (
    <span className="inline-block" onMouseEnter={(e) => show(e.currentTarget)} onMouseLeave={hide}>
      <button
        type="button"
        className="inline-flex items-center gap-1 rounded-full"
        aria-expanded={open}
        aria-controls={id}
        onClick={(e) => show(e.currentTarget)} /* tap on phones; hover/focus already opened it on desktop */
        onFocus={(e) => show(e.currentTarget)}
        onBlur={hide}
        onKeyDown={(e) => { if (e.key === 'Escape') hide(); }}
      >
        <StatusBadge status={order.status} />
        <i className="bi bi-info-circle text-muted" aria-hidden="true" />
        <span className="sr-only">{TITLE[order.status]}</span>
      </button>
      {open && (
        <span id={id} role="tooltip" className="card pointer-events-none fixed z-50 block w-64 p-3 text-start shadow-lg" style={{ top: pos.top, right: pos.right }}>
          <span className="block font-semibold">{TITLE[order.status]}</span>
          <span className={`mt-1 block ${r.note ? '' : 'text-muted'}`}>{r.note || 'مفيش سبب مكتوب.'}</span>
          <span className="masar-meta mt-2 block">
            {r.by && BY[r.by] ? `${BY[r.by]} · ` : ''}<span dir="ltr">{formatDate(r.at)}</span>
          </span>
        </span>
      )}
    </span>
  );
}

export default function StatusCell({ order, now, sla }) {
  const timing = stageTiming(order, now, sla);
  return (
    <div className="grid justify-items-start gap-1">
      {PROBLEM.has(order.status) ? <ReasonPopover order={order} /> : <StatusBadge status={order.status} />}
      {timing && <span className={`max-w-36 text-xs font-medium ${TONE[timing.tone]}`}>{timing.text}</span>}
    </div>
  );
}
