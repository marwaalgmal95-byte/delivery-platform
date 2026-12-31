// OWNER: Member 1 — Merchant. "استخدام الباقة الشهر ده" bar. Turns amber at 80%, red when the limit is reached.
import { Link } from 'react-router-dom';

export default function PlanUsage({ usage }) {
  if (!usage) return null;
  const { ordersThisMonth: used, monthlyOrderLimit: limit } = usage;
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const full = limit && used >= limit;
  const bar = full ? 'bg-danger' : pct >= 80 ? 'bg-warning' : 'bg-primary';

  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base">استخدام الباقة الشهر ده</h2>
        <p className="font-bold">{used} من {limit} طلب</p>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="استخدام الباقة">
        <div className={`h-full rounded-full ${bar} transition-[width]`} style={{ width: `${pct}%` }} />
      </div>
      {full && (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-danger">
          خلصت طلبات باقتك الشهر ده.
          <Link to="/pricing" className="font-semibold underline">غيّر الباقة</Link>
        </p>
      )}
    </div>
  );
}
