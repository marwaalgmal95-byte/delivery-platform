// OWNER: Team Leader — the vertical stages of one order, each with the time it happened.
const STEPS = [['CREATED', 'الطلب اتسجّل'], ['ASSIGNED', 'المندوب أخد الطلب'], ['IN_DELIVERY', 'خرج للتوصيل'], ['DELIVERED', 'اتسلّم']];
const END = { RETURNED: 'رجع للمحل', CANCELLED: 'اتلغى' };
const time = (iso) => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' }).format(new Date(iso));

// The last time each status happened: an order that went back to the queue shows its newest courier only.
function reachedAt(order) {
  const at = {};
  for (const h of order.history) {
    if (h.status === 'CREATED') { const first = at.CREATED || h.at; for (const k of Object.keys(at)) delete at[k]; at.CREATED = first; } else at[h.status] = h.at;
  }
  return at;
}

export default function TrackingSteps({ order }) {
  const at = reachedAt(order);
  const ended = END[order.status];
  const steps = ended ? [...STEPS.filter(([s]) => at[s]), [order.status, ended]] : STEPS;
  const current = steps.findLastIndex(([s]) => at[s]);
  return (
    <ol className="grid">
      {steps.map(([status, label], i) => {
        const done = i <= current;
        const bad = ended && i === steps.length - 1;
        return (
          <li key={status} className="relative flex gap-3 pb-5 last:pb-0" aria-current={i === current ? 'step' : undefined}>
            {i < steps.length - 1 && <span className={`absolute start-[11px] top-6 bottom-0 w-0.5 ${i < current ? 'bg-success' : 'bg-line'}`} aria-hidden="true" />}
            <span className={`z-1 grid size-6 flex-none place-items-center rounded-full text-xs ${bad ? 'bg-muted text-white' : done ? 'bg-success text-white' : 'border-2 border-line bg-card'}`} aria-hidden="true">
              {done && <i className={`bi ${bad ? 'bi-x-lg' : 'bi-check-lg'}`} />}
            </span>
            <div className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3">
              <span className={i === current ? 'font-bold' : done ? '' : 'text-muted'}>{label}{i === current && order.status === 'DELAYED' && ' (هيتأخر شوية)'}</span>
              {at[status] && <time className="text-muted" dateTime={at[status]}>{time(at[status])}</time>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
