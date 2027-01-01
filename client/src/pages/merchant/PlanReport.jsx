// OWNER: Member 1 — Merchant. «تقرير باقتك» on the dashboard: is the plan right for this merchant's volume,
// or would a smaller / bigger one fit better? Numbers from planReport.js; prices and limits from GET /plans.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../shared/api.js';
import { formatMoney } from '../../shared/format.js';
import { copyFor } from './planCopy.js';
import { planReport } from './planReport.js';

const money = (n) => formatMoney(Math.round(n));
const monthName = (iso) => new Date(iso).toLocaleDateString('ar-EG', { month: 'long' });

const VERDICT = {
  OK: { chip: 'مناسبة ليك', tone: 'bg-success-soft text-success', icon: 'bi-hand-thumbs-up-fill' },
  NEAR: { chip: 'قرّبت من الحد', tone: 'bg-warning-soft text-ink', icon: 'bi-speedometer2' },
  UP: { chip: 'محتاج باقة أكبر', tone: 'bg-danger-soft text-danger', icon: 'bi-arrow-up-circle-fill' },
  UP_SAVES: { chip: 'الأكبر أوفر ليك', tone: 'bg-info-soft text-info', icon: 'bi-piggy-bank-fill' },
  DOWN: { chip: 'ممكن توفّر', tone: 'bg-info-soft text-info', icon: 'bi-piggy-bank-fill' },
  NO_DATA: { chip: 'لسه بدري', tone: 'bg-page text-muted', icon: 'bi-hourglass-split' },
  OTHER: { chip: 'باقة شركات', tone: 'bg-info-soft text-info', icon: 'bi-building' },
};

function verdictText(r) {
  const cur = r.current && copyFor(r.current.plan).name;
  const to = r.target && copyFor(r.target).name;
  const limit = r.current?.plan.monthlyOrderLimit;
  switch (r.verdict) {
    case 'UP': return r.used
      ? `خلصت طلبات باقة ${cur} الشهر ده (${limit} طلب). ${to ? `باقة ${to} تكفي حجم شغلك (حوالي ${r.expected} طلب).` : ''}`
      : r.runsOutDay
      ? `على الشغل ده هتخلص طلبات باقة ${cur} (${limit} طلب) يوم ${r.runsOutDay} في الشهر. ${to ? `باقة ${to} تكفيك.` : ''}`
      : `شغلك (حوالي ${r.expected} طلب في الشهر) أكبر من حد باقة ${cur} (${limit} طلب). ${to ? `باقة ${to} تكفيك.` : ''}`;
    case 'NEAR': return `بتستخدم حوالي ${Math.round(r.current.use * 100)}% من حد باقة ${cur}. لو شغلك زاد شوية ${to ? `فكّر في باقة ${to}` : 'هتوصل للحد'}.`;
    case 'DOWN': return `شغلك (حوالي ${r.expected} طلب في الشهر) يكفيه باقة ${to}، وهتوفّر حوالي ${money(r.saving)} في الشهر من الاشتراك والعمولة.`;
    case 'UP_SAVES': return `على حجم شغلك، عمولة باقة ${to} الأقل هتوفّرلك حوالي ${money(r.saving)} في الشهر حتى بعد سعر الاشتراك.`;
    case 'NO_DATA': return `آخر 30 يوم فيهم ${r.expected} ${r.expected === 1 ? 'طلب' : 'طلبات'} بس، ودول مش كفاية نحكم بيهم على باقتك. التقرير بيبقى أدق أول ما تبعت 5 طلبات أو أكتر.`;
    case 'OTHER': return 'باقتك للشركات بمناديب مخصصين، فالتقرير ده للباقات العادية بس.';
    default: return `باقة ${cur} مناسبة لحجم شغلك، ومفيش باقة تانية أوفر ليك.`;
  }
}

function Stat({ label, value, hint }) {
  return (
    <div className="rounded-btn bg-page p-3">
      <p className="masar-meta">{label}</p>
      <p className="mt-0.5 text-lg font-bold" dir="auto">{value}</p>
      {hint && <p className="masar-meta mt-0.5">{hint}</p>}
    </div>
  );
}

export default function PlanReport({ orders, merchant, loading }) {
  const [plans, setPlans] = useState(null);
  const [failed, setFailed] = useState(false);
  const [now] = useState(() => new Date().toISOString());
  useEffect(() => { api.plans().then(setPlans).catch(() => setFailed(true)); }, []);

  const currentId = merchant?.subscription?.planId;
  const used = merchant?.usage?.ordersThisMonth ?? 0;
  const r = useMemo(
    () => (plans && currentId ? planReport({ plans, currentId, orders, usedThisMonth: used, now }) : null),
    [plans, currentId, orders, used, now],
  );

  if (failed) return null; // the rest of the dashboard still works without it
  if (!r || loading) return <div className="card h-56 animate-pulse bg-line/40" aria-busy="true" aria-label="بنجهّز تقرير باقتك" />;

  const v = VERDICT[r.verdict];
  const limit = r.current?.plan.monthlyOrderLimit;
  const most = Math.max(1, limit || 0, ...r.months.map((m) => m.count));

  return (
    <section className="card grid gap-4 p-4" aria-labelledby="plan-report-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="plan-report-title" className="text-base">تقرير باقتك {r.current && <span className="text-muted">· {copyFor(r.current.plan).name}</span>}</h2>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ${v.tone}`}>
          <i className={`bi ${v.icon}`} aria-hidden="true" />{v.chip}
        </span>
      </div>

      <p className="font-semibold">{verdictText(r)}</p>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Stat label="طلبات آخر 30 يوم" value={r.last30.count} />
        <Stat
          label="متوقع الشهر ده"
          value={r.projected ?? '—'}
          hint={r.projected === null ? `لسه بدري (يوم ${r.day})` : `${r.usedThisMonth} لحد يوم ${r.day}`}
        />
        <Stat label="متوسط الطلب" value={r.last30.count ? money(r.last30.avg) : '—'} />
        <Stat
          label="بتدفع في الشهر"
          value={r.current ? money(r.current.total) : '—'}
          hint={r.perOrder ? `حوالي ${money(r.perOrder)} للطلب` : 'اشتراك + عمولة'}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Each plan at this merchant's volume */}
        <div className="min-w-0">
          <table className="table text-sm">
            <caption className="masar-meta pb-1 text-start">لو حجم شغلك {r.expected} طلب في الشهر</caption>
            <thead>
              <tr><th scope="col">الباقة</th><th scope="col">الحد</th><th scope="col">تكلفتك في الشهر</th></tr>
            </thead>
            <tbody>
              {r.options.map((o) => {
                const isCur = o.plan.id === r.current?.plan.id;
                const isTarget = o.plan.id === r.target?.id;
                return (
                  <tr key={o.plan.id} className={isTarget ? 'bg-info-soft' : ''}>
                    <td className="font-semibold">
                      {copyFor(o.plan).name}
                      {isCur && <span className="masar-meta"> · باقتك</span>}
                      {isTarget && <span className="text-xs font-bold text-primary"> · المقترحة</span>}
                    </td>
                    <td>{o.plan.monthlyOrderLimit ?? '∞'}</td>
                    <td dir="ltr" className="text-start">
                      {o.fits ? money(o.total) : <span className="text-danger">مش هتكفيك</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="masar-meta mt-1">التكلفة = الاشتراك + عمولة المنصة على متوسط طلبك.</p>
        </div>

        {/* Last 3 months against the current limit */}
        <div className="grid content-start gap-2">
          <p className="text-sm font-semibold">طلباتك آخر 3 شهور{limit ? ` (حد باقتك ${limit})` : ''}</p>
          <ul className="grid gap-2">
            {r.months.map((m) => (
              <li key={m.from} className="grid grid-cols-[4.5rem_minmax(0,1fr)_3rem] items-center gap-2 text-sm">
                <span className={m.current ? 'font-semibold' : 'text-muted'}>{monthName(m.from)}</span>
                <span className="relative h-2.5 rounded-full bg-page" aria-hidden="true">
                  <span className={`absolute inset-y-0 start-0 rounded-full ${limit && m.count > limit ? 'bg-danger' : 'bg-primary'}`} style={{ width: `${(m.count / most) * 100}%`, minWidth: m.count ? 4 : 0 }} />
                  {limit && <span className="absolute -inset-y-1 w-0.5 bg-ink/50" style={{ insetInlineStart: `${(limit / most) * 100}%` }} />}
                </span>
                <b className="text-end">{m.count}{m.current && <span className="masar-meta font-normal"> لسه</span>}</b>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Link to="/pricing" className={`btn justify-self-start ${r.target ? 'btn-masar-primary' : 'btn-masar-outline'}`}>
        <i className="bi bi-box-seam" aria-hidden="true" />{r.target ? `شوف باقة ${copyFor(r.target).name}` : 'قارن الباقات'}
      </Link>
    </section>
  );
}
