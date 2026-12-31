// OWNER: Member 1 — Merchant. «اشتراكك» on /pricing: plan, status, renewal or trial days left,
// monthly price, and this month's orders against the plan limit (amber at 80%, red when used up).
import { formatDate, formatMoney } from '../../shared/format.js';
import { PLAN_COPY } from './planCopy.js';

const DAY = 86400000;

// The server stops new orders when the plan is cancelled or the trial has run out (402 PLAN_LIMIT_REACHED).
function subscriptionState(sub, now) {
  if (!sub) return null;
  if (sub.status === 'CANCELLED') return { key: 'cancelled', label: 'ملغية', tone: 'bg-danger-soft text-danger', blocked: true };
  const daysLeft = Math.max(0, Math.ceil((new Date(sub.renewsAt) - new Date(now)) / DAY));
  if (sub.status === 'TRIAL') {
    return daysLeft > 0
      ? { key: 'trial', label: 'تجربة مجانية', tone: 'bg-info-soft text-primary', daysLeft }
      : { key: 'expired', label: 'التجربة خلصت', tone: 'bg-danger-soft text-danger', blocked: true };
  }
  return { key: 'active', label: 'مفعّلة', tone: 'bg-success-soft text-success', daysLeft };
}

function Usage({ usage, blocked }) {
  const { ordersThisMonth: used, monthlyOrderLimit: limit } = usage;
  if (limit === null) {
    return <p><span className="font-bold">{used}</span> طلب الشهر ده · <span className="text-muted">من غير حد</span></p>;
  }
  const pct = Math.min(100, Math.round((used / limit) * 100));
  const full = used >= limit;
  const near = !full && pct >= 80;
  const bar = full ? 'bg-danger' : near ? 'bg-warning' : 'bg-primary';
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-muted">طلبات الشهر ده</span>
        <span className="font-bold">{used} من {limit}</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="استخدام الباقة">
        <div className={`h-full rounded-full ${bar} transition-[width]`} style={{ width: `${pct}%` }} />
      </div>
      {!blocked && <p className={`mt-2 text-sm ${full ? 'text-danger' : near ? 'text-ink' : 'text-muted'}`}>
        {full ? 'خلصت طلبات باقتك الشهر ده، ومش هتقدر تعمل طلبات جديدة.' : near ? `قربت توصل للحد: فاضل ${limit - used} طلب بس.` : `فاضل ${limit - used} طلب.`}
        {(full || near) && <a href="#plans" className="ms-2 font-semibold text-primary underline">رقّي باقتك</a>}
      </p>}
    </div>
  );
}

// Product returns count toward the plan, courier returns don't (order.returnFault, set by operations).
function MonthReturns({ split }) {
  if (!split.total) return null;
  return (
    <div className="grid gap-1.5 rounded-btn bg-page p-3 text-sm">
      <p className="flex flex-wrap justify-between gap-2"><span className="font-semibold">مرتجعات الشهر ده</span><span className="font-bold">{split.total}</span></p>
      {split.tracked ? (
        <>
          <p className="flex flex-wrap justify-between gap-2"><span>بسبب المنتج</span><span>{split.product} · <span className="text-danger">اتحسبت من باقتك</span></span></p>
          <p className="flex flex-wrap justify-between gap-2"><span>بسبب المندوب</span><span>{split.courier} · <span className="text-success">مااتحسبتش</span></span></p>
          {split.customer > 0 && <p className="flex flex-wrap justify-between gap-2"><span>بسبب العميل</span><span>{split.customer} · <span className="text-muted">اتحسبت من باقتك</span></span></p>}
          {split.undecided > 0 && <p className="masar-meta">{split.undecided} لسه العمليات ماحددتش سببها.</p>}
        </>
      ) : (
        <p className="masar-meta">العمليات لسه بتحدد سبب المرتجع. لو السبب المندوب، مش هيتحسب من باقتك.</p>
      )}
    </div>
  );
}

export default function SubscriptionCard({ merchant, now, returns, onCancel }) {
  const sub = merchant.subscription;
  const plan = merchant.plan;
  const state = subscriptionState(sub, now);
  const name = PLAN_COPY[plan?.id]?.name || plan?.name || sub?.planId;
  const price = sub?.monthlyPrice ?? plan?.price ?? 0;

  return (
    <section className="card grid gap-4 p-5" aria-labelledby="my-plan">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="my-plan" className="text-base text-muted">اشتراكك</h2>
        {state && <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${state.tone}`}>{state.label}</span>}
      </header>

      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-2xl font-extrabold">باقة {name}</p>
        <p className="text-muted">
          {price === 0 ? 'مجانًا' : <><span dir="ltr" className="font-bold text-ink">{formatMoney(price)}</span> في الشهر</>}
          {sub?.dedicatedCouriers > 0 && ` · ${sub.dedicatedCouriers} مندوب`}
        </p>
      </div>

      {state?.key === 'trial' && <p>فاضل <span className="font-bold">{state.daysLeft} يوم</span> على نهاية التجربة، يوم <span dir="ltr" className="font-semibold">{formatDate(sub.renewsAt)}</span>. اختار باقة قبلها عشان طلباتك ماتقفش.</p>}
      {state?.key === 'active' && <p className="text-muted">بتتجدد يوم <span dir="ltr">{formatDate(sub.renewsAt)}</span></p>}
      {state?.blocked && (
        <p className="rounded-btn bg-danger-soft p-3 text-danger" role="alert">
          {state.key === 'cancelled' ? 'اشتراكك ملغي' : 'التجربة المجانية خلصت'}، ومش هتقدر تعمل طلبات جديدة.
          <a href="#plans" className="ms-2 font-semibold underline">اختار باقة</a>
        </p>
      )}

      {merchant.usage && <Usage usage={merchant.usage} blocked={state?.blocked} />}
      {returns && <MonthReturns split={returns} />}

      {onCancel && !state?.blocked && (
        <div className="border-t border-line pt-3">
          <button type="button" className="text-sm font-semibold text-danger hover:underline" onClick={onCancel}>إلغاء الاشتراك</button>
        </div>
      )}
    </section>
  );
}
