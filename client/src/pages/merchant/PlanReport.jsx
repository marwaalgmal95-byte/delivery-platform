// OWNER: Member 1 — Merchant. «تقرير الباقة» tab of the dashboard (?view=report): is the plan right for this
// merchant's volume, or would a smaller / bigger one fit better? Numbers from planReport.js; prices and limits
// from GET /plans. Part of Growth and above ("تقارير عن طلباتك"); on Starter the tab shows what it unlocks.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../shared/api.js';
import { formatMoney } from '../../shared/format.js';
import { copyFor } from './planCopy.js';
import { planReport } from './planReport.js';

const REPORT_PLANS = ['GROWTH', 'BUSINESS', 'FLEET']; // the plans that include reports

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

function Stat({ label, value, hint, icon }) {
  return (
    <div className="card flex items-start justify-between gap-3 p-4">
      <div className="min-w-0">
        <p className="text-muted">{label}</p>
        <p className="masar-kpi mt-1 truncate" dir="auto">{value}</p>
        {hint && <p className="masar-meta mt-0.5">{hint}</p>}
      </div>
      <i className={`bi ${icon} text-2xl text-primary`} aria-hidden="true" />
    </div>
  );
}

// Starter: the report is part of Growth and above
function Locked() {
  return (
    <section className="card grid justify-items-center gap-3 p-8 text-center" aria-labelledby="plan-report-title">
      <i className="bi bi-lock-fill text-4xl text-muted" aria-hidden="true" />
      <h2 id="plan-report-title">تقرير الباقة متاح من باقة النمو وأعلى</h2>
      <p className="max-w-lg text-muted">
        التقرير بيقولك باقتك مناسبة لحجم شغلك ولا لأ، بتدفع كام في الشهر وكام على الطلب الواحد،
        وكل باقة هتكلّفك كام، وطلباتك آخر 6 شهور.
      </p>
      <Link to="/pricing" className="btn btn-masar-primary"><i className="bi bi-box-seam" aria-hidden="true" />شوف باقة النمو</Link>
    </section>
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

  if (currentId && !REPORT_PLANS.includes(currentId)) return <Locked />;
  if (failed) {
    return <p className="card border-danger bg-danger-soft p-4 text-danger" role="alert">التقرير ماتحمّلش. دوس «تحديث» فوق وجرّب تاني.</p>;
  }
  if (!r || loading) {
    return (
      <div className="grid gap-4" aria-busy="true" aria-label="بنجهّز تقرير باقتك">
        <div className="card h-32 animate-pulse bg-line/40" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="card h-24 animate-pulse bg-line/40" />)}</div>
      </div>
    );
  }

  const v = VERDICT[r.verdict];
  const limit = r.current?.plan.monthlyOrderLimit;
  const most = Math.max(1, limit || 0, ...r.months.map((m) => m.count));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      {/* The verdict */}
      <section className="card grid gap-4 p-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center" aria-labelledby="plan-report-title">
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="plan-report-title">تقرير باقتك {r.current && <span className="text-muted">· {copyFor(r.current.plan).name}</span>}</h2>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ${v.tone}`}>
              <i className={`bi ${v.icon}`} aria-hidden="true" />{v.chip}
            </span>
          </div>
          <p className="text-lg font-semibold">{verdictText(r)}</p>
          <p className="masar-meta">محسوب على حجم شغلك: حوالي {r.expected} طلب في الشهر، متوسط الطلب {r.last30.count ? money(r.last30.avg) : '—'}.</p>
        </div>
        <Link to="/pricing" className={`btn justify-self-start ${r.target ? 'btn-masar-primary' : 'btn-masar-outline'}`}>
          <i className="bi bi-box-seam" aria-hidden="true" />{r.target ? `شوف باقة ${copyFor(r.target).name}` : 'قارن الباقات'}
        </Link>
      </section>

      {/* Numbers */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon="bi-calendar3" label="طلبات آخر 30 يوم" value={r.last30.count} hint="من غير الملغية" />
        <Stat
          icon="bi-graph-up-arrow"
          label="متوقع الشهر ده"
          value={r.projected ?? '—'}
          hint={r.projected === null ? `لسه بدري (يوم ${r.day} من الشهر)` : `${r.usedThisMonth} لحد يوم ${r.day}${limit ? ` · الحد ${limit}` : ''}`}
        />
        <Stat icon="bi-receipt" label="متوسط الطلب" value={r.last30.count ? money(r.last30.avg) : '—'} />
        <Stat
          icon="bi-wallet2"
          label="بتدفع في الشهر"
          value={r.current ? money(r.current.total) : '—'}
          hint={r.perOrder ? `حوالي ${money(r.perOrder)} على الطلب` : 'اشتراك + عمولة'}
        />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-2">
        {/* Each plan at this merchant's volume */}
        <section className="card grid gap-3 p-5" aria-labelledby="plan-report-compare">
          <div>
            <h2 id="plan-report-compare" className="text-lg">كل باقة هتكلّفك كام</h2>
            <p className="masar-meta">لو حجم شغلك {r.expected} طلب في الشهر. التكلفة = الاشتراك + عمولة المنصة.</p>
          </div>
          <table className="table">
            <thead>
              <tr><th scope="col">الباقة</th><th scope="col">الحد في الشهر</th><th scope="col">العمولة</th><th scope="col">تكلفتك في الشهر</th></tr>
            </thead>
            <tbody>
              {r.options.map((o) => {
                const isCur = o.plan.id === r.current?.plan.id;
                const isTarget = o.plan.id === r.target?.id;
                return (
                  <tr key={o.plan.id} className={isTarget ? 'bg-info-soft' : ''}>
                    <td className="font-semibold">
                      {copyFor(o.plan).name}
                      {isCur && <span className="masar-meta block">باقتك</span>}
                      {isTarget && <span className="block text-xs font-bold text-primary">المقترحة</span>}
                    </td>
                    <td>{o.plan.monthlyOrderLimit ?? '∞'}</td>
                    <td dir="ltr" className="text-start">{o.plan.commissionPct}%</td>
                    <td dir="ltr" className="text-start font-semibold">
                      {o.fits ? money(o.total) : <span className="font-normal text-danger">مش هتكفيك</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        {/* Last 6 months against the current limit */}
        <section className="card grid gap-3 p-5" aria-labelledby="plan-report-months">
          <div>
            <h2 id="plan-report-months" className="text-lg">طلباتك آخر 6 شهور</h2>
            <p className="masar-meta">{limit ? `الخط = حد باقتك (${limit} طلب)` : 'من غير الطلبات الملغية'}</p>
          </div>
          <ul className="grid gap-3">
            {r.months.map((m) => (
              <li key={m.from} className="grid grid-cols-[5rem_minmax(0,1fr)_3.5rem] items-center gap-3">
                <span className={m.current ? 'font-semibold' : 'text-muted'}>{monthName(m.from)}</span>
                <span className="relative h-3.5 rounded-full bg-page" aria-hidden="true">
                  <span className={`absolute inset-y-0 start-0 rounded-full ${limit && m.count > limit ? 'bg-danger' : 'bg-primary'}`} style={{ width: `${(m.count / most) * 100}%`, minWidth: m.count ? 4 : 0 }} />
                  {limit && <span className="absolute -inset-y-1 w-0.5 bg-ink/50" style={{ insetInlineStart: `${(limit / most) * 100}%` }} />}
                </span>
                <b className="text-end">{m.count}{m.current && <span className="masar-meta block font-normal">لسه</span>}</b>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
