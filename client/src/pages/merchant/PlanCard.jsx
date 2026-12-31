// OWNER: Member 1 — Merchant. One plan on /pricing: price, order limit, commission, extras, and the action.
// Fleet is priced per dedicated courier, so its card has a courier counter and a live total.
import { Link } from 'react-router-dom';
import { formatMoney } from '../../shared/format.js';
import { copyFor, FLEET_MAX, FLEET_MIN, STATUS_COPY } from './planCopy.js';

const toLatin = (s) => String(s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const clamp = (n) => Math.min(FLEET_MAX, Math.max(FLEET_MIN, n));

function Feature({ children, strong }) {
  return (
    <li className="flex items-start gap-2">
      <i className="bi bi-check2 mt-0.5 text-success" aria-hidden="true" />
      <span className={strong ? 'font-semibold' : ''}>{children}</span>
    </li>
  );
}

function CourierCounter({ value, onChange, id }) {
  const step = (d) => onChange(clamp(value + d));
  return (
    <div className="rounded-btn bg-page p-3">
      <label htmlFor={id} className="label">عدد المناديب لشركتك</label>
      <div className="flex items-center gap-2">
        <button type="button" className="btn btn-masar-outline size-10 bg-card px-0" onClick={() => step(-1)} disabled={value <= FLEET_MIN} aria-label="مندوب أقل">
          <i className="bi bi-dash-lg" aria-hidden="true" />
        </button>
        <input
          id={id} className="input w-16 text-center font-bold" inputMode="numeric" value={value}
          onChange={(e) => { const n = Number(toLatin(e.target.value).replace(/\D/g, '')); if (n) onChange(clamp(n)); }}
        />
        <button type="button" className="btn btn-masar-outline size-10 bg-card px-0" onClick={() => step(1)} disabled={value >= FLEET_MAX} aria-label="مندوب زيادة">
          <i className="bi bi-plus-lg" aria-hidden="true" />
        </button>
      </div>
      <p className="masar-meta mt-1.5">من {FLEET_MIN} لـ {FLEET_MAX} مندوب</p>
    </div>
  );
}

// onChoose is left out for the plan that's already active (nothing to do there).
function Action({ plan, isMerchant, current, onChoose, chooseLabel }) {
  if (!isMerchant) {
    return <Link to="/signup" className="btn btn-masar-primary w-full">{plan.price === 0 ? 'ابدأ مجانًا' : 'سجّل واختار الباقة'}</Link>;
  }
  if (current && !onChoose) {
    return <button type="button" className="btn btn-masar-outline w-full" disabled><i className="bi bi-check-circle" aria-hidden="true" />باقتك الحالية</button>;
  }
  return <button type="button" className="btn btn-masar-primary w-full" onClick={onChoose}>{chooseLabel || 'اختار الباقة'}</button>;
}

export default function PlanCard({ plan, current, status, isMerchant, couriers, onCouriers, onChoose, chooseLabel }) {
  const copy = copyFor(plan);
  const fleet = plan.id === 'FLEET';
  const highlight = current ? 'border-primary ring-2 ring-primary' : copy.recommended ? 'border-primary' : '';

  return (
    <article className={`card relative flex flex-col gap-4 p-5 ${highlight}`} aria-current={current ? 'true' : undefined}>
      {(current || copy.recommended) && (
        <span className={`absolute -top-3 start-4 rounded-full px-3 py-0.5 text-xs font-bold ${current ? 'bg-primary text-white' : 'bg-info-soft text-primary'}`}>
          {current ? `باقتك الحالية${status ? ` · ${STATUS_COPY[status] || status}` : ''}` : 'الأنسب لأغلب التجار'}
        </span>
      )}

      <header>
        <h2 className="flex items-baseline gap-2 text-lg">
          {copy.name}
          <span className="masar-meta" dir="ltr">{plan.name.split(' (')[0]}</span>
        </h2>
        <p className="masar-meta mt-0.5">{copy.tagline}</p>
      </header>

      <div>
        {plan.price === 0 ? (
          <p className="masar-kpi">مجانًا</p>
        ) : (
          <p className="flex flex-wrap items-baseline gap-x-1.5">
            <span className="masar-kpi" dir="ltr">{formatMoney(plan.price)}</span>
            <span className="text-muted">{fleet ? 'لكل مندوب في الشهر' : 'في الشهر'}</span>
          </p>
        )}
        {plan.price === 0 && <p className="masar-meta mt-0.5">ابدأ بتجربة مجانية</p>}
      </div>

      {fleet && (
        <>
          <CourierCounter id={`couriers-${plan.id}`} value={couriers} onChange={onCouriers} />
          <p className="flex flex-wrap items-baseline justify-between gap-2 border-y border-line py-2" aria-live="polite">
            <span className="text-muted">الإجمالي في الشهر</span>
            <span className="text-lg font-extrabold" dir="ltr">{formatMoney(plan.price * couriers)}</span>
          </p>
        </>
      )}

      <ul className="grid gap-2 text-sm">
        <Feature strong>{plan.monthlyOrderLimit === null ? 'طلبات من غير حد' : `${plan.monthlyOrderLimit.toLocaleString('en-US')} طلب في الشهر`}</Feature>
        <Feature strong>{plan.commissionPct === 0 ? 'من غير عمولة على الطلبات' : `عمولة ${plan.commissionPct}% على كل طلب يتسلّم`}</Feature>
        {copy.extras.map((f) => <Feature key={f}>{f}</Feature>)}
      </ul>

      <div className="mt-auto">
        <Action plan={plan} isMerchant={isMerchant} current={current} onChoose={onChoose} chooseLabel={chooseLabel} />
      </div>
    </article>
  );
}
