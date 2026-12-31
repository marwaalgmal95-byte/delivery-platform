// OWNER: Member 1 — Merchant. "الشكاوى" view of the dashboard, two tabs:
// - التقييم وشكاوى العملاء: operations check each customer complaint and decide whose fault it was.
//   The courier's fault (delay, behaviour...) does not touch the merchant's rating; the product's fault
//   (wrong item, damaged, missing) does. The outcome comes from GET /merchants/me/feedback.
// - شكاوى المندوبين: pick the courier by name (from the couriers who carried this merchant's orders),
//   the order, the reason, and explain if needed. Sent as POST /complaints, againstRole 'courier'.
import { useEffect, useState } from 'react';
import { api } from '../../shared/api.js';
import { formatDate } from '../../shared/format.js';
import { friendlyError } from './friendlyError.js';
import { CATEGORY, STATUS, useMyComplaints } from './useMyComplaints.js';
import { useOrderCouriers } from './useOrderCouriers.js';

// Reasons a merchant has with a courier, mapped to the API's complaint categories.
const COURIER_REASONS = [
  { id: 'DELAY', label: 'اتأخر في الاستلام أو التوصيل' },
  { id: 'BEHAVIOUR', label: 'سلوك أو طريقة تعامل' },
  { id: 'DAMAGED', label: 'الطلب اتبهدل أو اتكسر معاه' },
  { id: 'PAYMENT', label: 'مشكلة في تحصيل الفلوس' },
  { id: 'OTHER', label: 'سبب تاني' },
];
const REASON = Object.fromEntries(COURIER_REASONS.map((r) => [r.id, r.label]));

// The title already shows the courier and the reason: drop those lines from the message.
const details = (msg) => msg.split('\n').filter((l) => !/^(المندوب|السبب): /.test(l)).join('\n').trim();

const VEHICLE = { bicycle: 'عجلة', motorcycle: 'موتوسيكل', car: 'عربية', quarter_truck: 'ربع نقل', half_truck: 'نص نقل' };

function StatusChip({ status }) {
  const s = STATUS[status] || { text: status, tone: 'bg-page' };
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${s.tone}`}>{s.text}</span>;
}

function FaultRule({ icon, tone, title, affects, examples }) {
  return (
    <div className="flex gap-3 rounded-btn border border-line p-3">
      <i className={`bi ${icon} text-2xl ${tone}`} aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-bold">{title}</p>
        <p className={affects ? 'text-danger' : 'text-success'}>{affects ? 'بتأثر على تقييمك' : 'مش بتأثر على تقييمك'}</p>
        <p className="masar-meta mt-0.5">{examples}</p>
      </div>
    </div>
  );
}

const FAULT = { merchant: 'المشكلة من المنتج', courier: 'المشكلة من المندوب', customer: 'مشكلة من عند العميل', platform: 'مشكلة من المنصة' };

function CustomerFeedback() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { let on = true; api.myFeedback().then((d) => { if (on) setData(d); }, (e) => { if (on) setError(e.message); }); return () => { on = false; }; }, []);
  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-4 rounded-btn bg-page p-4">
        <i className="bi bi-star text-3xl text-warning" aria-hidden="true" />
        <div>
          <p className="font-bold">{error ? friendlyError(error) : !data ? 'بنحمّل…' : data.rating === null ? 'لسه مفيش تقييم ليك' : `${data.rating} من 5`}</p>
          <p className="text-muted">{data?.rating != null ? `من ${data.delivered} طلب اتسلّم، ${data.against ? `${data.against} شكوى كانت من المنتج` : 'ومفيش شكاوى كانت من المنتج'}.` : 'العمليات بتراجع كل شكوى من عميل وتحدد المشكلة كانت من مين، والنتيجة بتظهر هنا.'}</p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <FaultRule icon="bi-truck" tone="text-info" title="لو المشكلة من المندوب" affects={false} examples="زي التأخير، أو طريقة التعامل مع العميل، أو التحصيل." />
        <FaultRule icon="bi-box-seam" tone="text-danger" title="لو المشكلة من المنتج" affects examples="زي صنف غلط، أو حاجة ناقصة، أو المنتج نفسه بايظ." />
      </div>
      {data?.items.length > 0 && <ul className="grid gap-2">{data.items.map((c) => (
        <li key={c.id} className="rounded-btn border border-line p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><b>{CATEGORY[c.category] || c.category}</b><span className={c.affectsRating ? 'text-danger' : 'text-success'}>{FAULT[c.fault]}</span></div>
          <p className="mt-1 whitespace-pre-wrap">{c.message}</p>
          <p className="masar-meta"><span dir="ltr">{c.orderId}</span> · قرار العمليات: {c.resolution}</p>
        </li>))}</ul>}
      <p className="masar-meta">الشكوى اللي العمليات تثبت إنها صح بس هي اللي بتتحسب. لو عندك مشكلة مع عميل ابعتها من «راسل العمليات» فوق.</p>
    </div>
  );
}

const EMPTY = { courierId: '', orderId: '', category: 'DELAY', details: '' };

function CourierComplaints({ orders, complaints }) {
  const couriers = useOrderCouriers(orders);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const mine = complaints.list.filter((c) => c.againstRole === 'courier');
  const orderById = Object.fromEntries(orders.map((o) => [o.id, o]));
  const nameOf = Object.fromEntries(couriers.map((c) => [c.id, c.name]));
  const chosen = couriers.find((c) => c.id === form.courierId);

  const update = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((x) => ({ ...x, ...Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])) }));
  };
  // Choosing a courier picks their newest order; the merchant can change it.
  const pickCourier = (c) => update({ courierId: c.id, orderId: c.orders[0]?.id || '' });

  async function submit(e) {
    e.preventDefault();
    setResult(null);
    const err = {};
    if (!form.courierId) err.courierId = 'اختار المندوب.';
    else if (!form.orderId) err.orderId = 'اختار الطلب اللي حصلت فيه المشكلة.';
    setErrors(err);
    if (Object.keys(err).length) return;
    // The name and reason go first, so operations read the whole story at a glance.
    const message = [`المندوب: ${chosen.name}`, `السبب: ${REASON[form.category]}`, form.details.trim()].filter(Boolean).join('\n');
    setBusy(true);
    try {
      await complaints.send({ orderId: form.orderId, category: form.category, message, againstRole: 'courier' });
      setForm(EMPTY);
      setResult({ ok: true, text: 'الشكوى اتبعتت للعمليات، وهتلاقي ردهم هنا.' });
    } catch (ex) {
      setResult({ ok: false, text: `الشكوى ماتبعتتش: ${friendlyError(ex.message)}` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <form className="grid content-start gap-4" onSubmit={submit} noValidate>
        <h3 className="font-bold">شكوى جديدة من مندوب</h3>

        <fieldset>
          <legend className="label">المندوب</legend>
          {couriers.length === 0 ? (
            <p className="text-muted">مفيش مندوبين شالوا طلبات ليك لسه.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {couriers.map((c) => {
                const on = form.courierId === c.id;
                return (
                  <label key={c.id} className={`flex cursor-pointer items-center gap-3 rounded-btn border p-2.5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary ${on ? 'border-primary bg-info-soft/50' : 'border-line hover:border-primary'}`}>
                    <input type="radio" name="cc-courier" className="sr-only" checked={on} onChange={() => pickCourier(c)} />
                    <span className={`grid size-9 flex-none place-items-center rounded-full ${on ? 'bg-primary text-white' : 'bg-page text-muted'}`} aria-hidden="true">
                      <i className="bi bi-person" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{c.loading ? 'بنجيب الاسم…' : c.name}</span>
                      <span className="masar-meta block">
                        {VEHICLE[c.vehicleType] ? `${VEHICLE[c.vehicleType]} · ` : ''}{c.orders.length} {c.orders.length === 1 ? 'طلب' : 'طلبات'} معاك
                      </span>
                    </span>
                    {on && <i className="bi bi-check-circle-fill ms-auto text-primary" aria-hidden="true" />}
                  </label>
                );
              })}
            </div>
          )}
          {errors.courierId && <p className="mt-1 text-xs text-danger" role="alert">{errors.courierId}</p>}
        </fieldset>

        {chosen && (
          <div>
            <label htmlFor="cc-order" className="label">الطلب</label>
            <select id="cc-order" className={`input ${errors.orderId ? 'border-danger' : ''}`} value={form.orderId} onChange={(e) => update({ orderId: e.target.value })} aria-invalid={!!errors.orderId}>
              {chosen.orders.map((o) => <option key={o.id} value={o.id}>{o.id} · {o.customerName} · {formatDate(o.createdAt)}</option>)}
            </select>
            {errors.orderId && <p className="mt-1 text-xs text-danger">{errors.orderId}</p>}
          </div>
        )}

        <fieldset>
          <legend className="label">سبب المشكلة</legend>
          <div className="flex flex-wrap gap-2">
            {COURIER_REASONS.map((r) => (
              <label key={r.id} className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary ${form.category === r.id ? 'border-primary bg-primary text-white' : 'border-line hover:border-primary'}`}>
                <input type="radio" name="cc-reason" className="sr-only" checked={form.category === r.id} onChange={() => update({ category: r.id })} />
                {r.label}
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="cc-details" className="label">اشرح اللي حصل (اختياري)</label>
          <textarea id="cc-details" rows={3} maxLength={850} className="input" value={form.details} onChange={(e) => update({ details: e.target.value })} placeholder="مثلاً: وصل بعد ساعة ومارضيش يستنى العميل" />
        </div>

        {result && <p className={`rounded-btn p-3 ${result.ok ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'}`} role={result.ok ? 'status' : 'alert'}>{result.text}</p>}
        <button type="submit" className="btn btn-masar-primary" disabled={busy}>
          <i className="bi bi-send" aria-hidden="true" />{busy ? 'بنبعت…' : 'ابعت للعمليات'}
        </button>
      </form>

      <div className="min-w-0">
        <h3 className="mb-3 font-bold">شكاويك اللي فاتت</h3>
        {complaints.loading && <p className="masar-meta">بنحمّل…</p>}
        {complaints.error && <p className="text-danger" role="alert">{friendlyError(complaints.error)}</p>}
        {!complaints.loading && mine.length === 0 && <p className="text-muted">مفيش شكاوى من مندوبين.</p>}
        <ul className="grid gap-2">
          {mine.map((c) => {
            const o = orderById[c.orderId];
            const courier = o?.courierId && nameOf[o.courierId];
            return (
              <li key={c.id} className="rounded-btn border border-line p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{courier || 'مندوب'} · {REASON[c.category] || CATEGORY[c.category] || c.category}</span>
                  <StatusChip status={c.status} />
                </div>
                <p className="masar-meta mt-0.5">
                  <span dir="ltr">{c.orderId}</span>
                  {o && <> · {o.customerName}</>}
                  {' · '}<span dir="ltr">{formatDate(c.createdAt)}</span>
                </p>
                {details(c.message) && <p className="mt-1.5 whitespace-pre-wrap">{details(c.message)}</p>}
                {c.resolution && (
                  <p className="mt-2 rounded-btn bg-page p-2"><span className="font-bold text-primary">رد العمليات: </span>{c.resolution}</p>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

const TABS = [
  { id: 'customers', label: 'التقييم وشكاوى العملاء', icon: 'bi-star' },
  { id: 'couriers', label: 'شكاوى المندوبين', icon: 'bi-person-badge' },
];

export default function ComplaintsPanel({ orders }) {
  const [tab, setTab] = useState('customers');
  const complaints = useMyComplaints(30000);

  return (
    <section className="card min-w-0 p-4" aria-labelledby="complaints-title">
      <h2 id="complaints-title">الشكاوى</h2>
      <div className="mt-3 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            className={`-mb-px flex items-center gap-1.5 border-b-2 px-2 py-2 text-sm font-semibold sm:px-3 sm:text-base whitespace-nowrap ${tab === t.id ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-ink'}`}
            onClick={() => setTab(t.id)}
          >
            <i className={`bi ${t.icon} hidden sm:inline`} aria-hidden="true" />{t.label}
          </button>
        ))}
      </div>
      <div className="pt-4" role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'customers' ? <CustomerFeedback /> : <CourierComplaints orders={orders} complaints={complaints} />}
      </div>
    </section>
  );
}
