// OWNER: Member 1 — Merchant. Checkout page, shown at /merchant/checkout?plan=<planId>[&couriers=N] after the
// confirm dialog: the merchant checks their details, picks a payment method, then pays.
// Payment is SIMULATED: nothing typed here leaves the browser; only POST /merchants/me/subscription is sent.
// On success it goes back to the merchant dashboard, which shows the success alert.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../shared/api.js';
import { formatDate, formatMoney } from '../../shared/format.js';
import { friendlyError } from './friendlyError.js';
import MerchantDetails from './MerchantDetails.jsx';
import { copyFor } from './planCopy.js';

const DAY = 24 * 60 * 60 * 1000;
const dateOnly = (iso) => formatDate(iso).split(',')[0];
const digits = (s) => String(s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');
const TEST_CARD = { number: '4242 4242 4242 4242', name: 'TEST MERCHANT', expiry: '12/30', cvv: '123' };

const METHODS = [
  { id: 'card', label: 'كارت بنكي', hint: 'فيزا، ماستركارد، ميزة', icon: 'bi-credit-card-2-front' },
  { id: 'wallet', label: 'محفظة موبايل', hint: 'فودافون كاش، اتصالات كاش، أورنج كاش، WE Pay', icon: 'bi-phone' },
  { id: 'instapay', label: 'إنستاباي', hint: 'تحويل فوري من البنك', icon: 'bi-lightning-charge' },
  { id: 'fawry', label: 'فوري', hint: 'ادفع كاش من أي منفذ فوري', icon: 'bi-shop-window' },
];

// Each method's fields and checks. Returns an error per field, or {} when it is ready.
function validate(method, f) {
  const e = {};
  if (method === 'card') {
    if (digits(f.number).length !== 16) e.number = 'رقم الكارت 16 رقم';
    if (f.name.trim().length < 3) e.name = 'اكتب الاسم اللي على الكارت';
    const [mm, yy] = f.expiry.split('/');
    if (!/^\d{2}\/\d{2}$/.test(f.expiry) || +mm < 1 || +mm > 12) e.expiry = 'اكتبه كده: 12/30';
    else if (new Date(2000 + +yy, +mm, 1) <= new Date()) e.expiry = 'الكارت ده منتهي';
    if (!/^\d{3}$/.test(f.cvv)) e.cvv = '3 أرقام ورا الكارت';
  }
  if (method === 'wallet' && !/^01[0125]\d{8}$/.test(digits(f.wallet))) e.wallet = 'رقم موبايل مصري 11 رقم، بيبدأ بـ 01';
  if (method === 'instapay' && !/^(01[0125]\d{8}|[\w.-]+@instapay)$/i.test(f.instapay.trim())) e.instapay = 'رقم موبايل أو عنوان زي name@instapay';
  return e;
}

function Field({ id, label, error, children, className = '' }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{label}</label>
      {children}
      {error && <p id={`${id}-err`} className="mt-1 text-xs text-danger" role="alert">{error}</p>}
    </div>
  );
}

function Steps() {
  const steps = ['اختيار الباقة', 'البيانات والدفع', 'التفعيل'];
  return (
    <ol className="flex flex-wrap items-center gap-2 text-sm" aria-label="خطوات الاشتراك">
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-2" aria-current={i === 1 ? 'step' : undefined}>
          <span className={`grid size-7 place-items-center rounded-full font-bold ${i === 0 ? 'bg-success text-white' : i === 1 ? 'bg-primary text-white' : 'bg-line text-muted'}`}>
            {i === 0 ? <i className="bi bi-check2" aria-hidden="true" /> : i + 1}
          </span>
          <span className={i === 1 ? 'font-semibold' : 'text-muted'}>{s}</span>
          {i < steps.length - 1 && <i className="bi bi-chevron-left text-muted" aria-hidden="true" />}
        </li>
      ))}
    </ol>
  );
}

export default function Checkout({ plan, merchant, couriers }) {
  const navigate = useNavigate();
  const [method, setMethod] = useState('card');
  const [form, setForm] = useState({ number: '', name: '', expiry: '', cvv: '', wallet: merchant.phone || '', instapay: '' });
  const [details, setDetails] = useState(merchant); // updated in place when the merchant edits them
  const [editing, setEditing] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [fawryRef] = useState(() => String(Math.floor(1e8 + Math.random() * 9e8)));

  useEffect(() => { window.scrollTo(0, 0); }, []); // the plans page may have been scrolled down

  const fleet = plan.id === 'FLEET';
  const total = fleet ? plan.price * couriers : plan.price;
  const free = total === 0;
  const name = copyFor(plan).name;
  const [{ start, end }] = useState(() => ({ start: new Date().toISOString(), end: new Date(Date.now() + 30 * DAY).toISOString() }));
  const errors = free ? {} : validate(method, form);
  const show = (k) => (tried ? errors[k] : null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const methodLabel = METHODS.find((m) => m.id === method)?.label;

  function onNumber(e) {
    const d = digits(e.target.value).slice(0, 16);
    setForm((f) => ({ ...f, number: d.replace(/(\d{4})(?=\d)/g, '$1 ') }));
  }
  function onExpiry(e) {
    const d = digits(e.target.value).slice(0, 4);
    setForm((f) => ({ ...f, expiry: d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d }));
  }

  async function pay(e) {
    e.preventDefault();
    setTried(true);
    if (editing || !confirmed || Object.keys(errors).length) return;
    setBusy(true); setError(null);
    try {
      await api.choosePlan(plan.id, fleet ? couriers : undefined);
      window.scrollTo(0, 0);
      navigate('/merchant', { replace: true, state: { paid: { plan: name, amount: total, method: free ? null : methodLabel, renewsAt: end } } });
    } catch (err) {
      setError(friendlyError(err.message));
      setBusy(false);
    }
  }

  const input = (k, extra = {}) => ({
    id: `pay-${k}`, value: form[k], onChange: set(k), className: 'input', disabled: busy,
    'aria-invalid': !!show(k), 'aria-describedby': show(k) ? `pay-${k}-err` : undefined, ...extra,
  });

  return (
    <form className="grid grid-cols-[minmax(0,1fr)] gap-6" onSubmit={pay} noValidate>
      <header className="grid gap-3">
        <Link to="/pricing" className="justify-self-start text-sm text-primary hover:underline">
          <i className="bi bi-arrow-right me-1" aria-hidden="true" />رجوع للباقات
        </Link>
        <h1>الدفع</h1>
        <Steps />
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid gap-5">
          {/* 1. Details */}
          <MerchantDetails
            merchant={details} editing={editing} onEditing={setEditing} confirmed={confirmed} onConfirmed={setConfirmed}
            tried={tried} busy={busy} onSaved={setDetails}
          />

          {/* 2. Payment method */}
          {!free && (
            <section className="card grid gap-4 p-5" aria-labelledby="pay-method">
              <h2 id="pay-method" className="text-lg">طريقة الدفع</h2>
              <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-labelledby="pay-method">
                {METHODS.map((m) => (
                  <label key={m.id} className={`flex cursor-pointer items-start gap-3 rounded-btn border p-3 ${method === m.id ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-line hover:border-primary/50'}`}>
                    <input type="radio" name="method" value={m.id} className="sr-only" checked={method === m.id} onChange={() => { setMethod(m.id); setTried(false); }} disabled={busy} />
                    <i className={`bi ${m.icon} text-xl ${method === m.id ? 'text-primary' : 'text-muted'}`} aria-hidden="true" />
                    <span className="grid">
                      <span className="font-semibold">{m.label}</span>
                      <span className="masar-meta">{m.hint}</span>
                    </span>
                  </label>
                ))}
              </div>

              {method === 'card' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id="pay-number" label="رقم الكارت" error={show('number')} className="sm:col-span-2">
                    <input {...input('number', { onChange: onNumber, inputMode: 'numeric', autoComplete: 'off', dir: 'ltr', placeholder: '0000 0000 0000 0000' })} />
                  </Field>
                  <Field id="pay-name" label="الاسم على الكارت" error={show('name')} className="sm:col-span-2">
                    <input {...input('name', { autoComplete: 'off', dir: 'ltr' })} />
                  </Field>
                  <Field id="pay-expiry" label="تاريخ الانتهاء" error={show('expiry')}>
                    <input {...input('expiry', { onChange: onExpiry, inputMode: 'numeric', autoComplete: 'off', dir: 'ltr', placeholder: 'MM/YY' })} />
                  </Field>
                  <Field id="pay-cvv" label="CVV" error={show('cvv')}>
                    <input {...input('cvv', { onChange: (e) => setForm((f) => ({ ...f, cvv: digits(e.target.value).slice(0, 3) })), inputMode: 'numeric', autoComplete: 'off', dir: 'ltr', placeholder: '123' })} />
                  </Field>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-btn bg-warning-soft p-3 text-sm sm:col-span-2">
                    <span><i className="bi bi-exclamation-triangle me-1 text-warning" aria-hidden="true" />دفع تجريبي: ماتكتبش بيانات كارتك الحقيقي.</span>
                    <button type="button" className="font-semibold text-primary underline" onClick={() => setForm((f) => ({ ...f, ...TEST_CARD }))} disabled={busy}>استخدم كارت التجربة</button>
                  </div>
                </div>
              )}

              {method === 'wallet' && (
                <Field id="pay-wallet" label="رقم المحفظة" error={show('wallet')}>
                  <input {...input('wallet', { inputMode: 'tel', dir: 'ltr', placeholder: '01xxxxxxxxx' })} />
                  <p className="masar-meta mt-1">هيوصلك طلب دفع على الرقم ده توافق عليه من تطبيق المحفظة.</p>
                </Field>
              )}

              {method === 'instapay' && (
                <Field id="pay-instapay" label="رقم الموبايل أو عنوان إنستاباي" error={show('instapay')}>
                  <input {...input('instapay', { dir: 'ltr', placeholder: 'name@instapay' })} />
                  <p className="masar-meta mt-1">هيوصلك طلب تحويل على إنستاباي توافق عليه.</p>
                </Field>
              )}

              {method === 'fawry' && (
                <div className="grid gap-1 rounded-btn bg-page p-3 text-sm">
                  <p>رقم الدفع بتاعك في فوري:</p>
                  <p className="text-2xl font-extrabold tracking-widest" dir="ltr">{fawryRef}</p>
                  <p className="masar-meta">ادفع بيه في أي منفذ فوري خلال 48 ساعة. في النسخة التجريبية الباقة بتتفعّل على طول.</p>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Summary */}
        <aside className="card grid gap-3 p-5 lg:sticky lg:top-4" aria-labelledby="pay-summary">
          <h2 id="pay-summary" className="text-lg">ملخص الطلب</h2>
          <p className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-semibold">باقة {name}</span>
            <span className="masar-meta" dir="ltr">{plan.name.split(' (')[0]}</span>
          </p>
          <dl className="grid gap-2 text-sm">
            <div className="flex justify-between gap-2"><dt className="text-muted">المدة</dt><dd>30 يوم</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">من</dt><dd dir="ltr">{dateOnly(start)}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">لحد</dt><dd dir="ltr">{dateOnly(end)}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">الطلبات</dt><dd>{plan.monthlyOrderLimit === null ? 'من غير حد' : `${plan.monthlyOrderLimit.toLocaleString('en-US')} في الشهر`}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">العمولة</dt><dd>{plan.commissionPct ? `${plan.commissionPct}% على كل طلب يتسلّم` : 'من غير عمولة'}</dd></div>
            {fleet && (
              <div className="flex justify-between gap-2">
                <dt className="text-muted">المناديب</dt>
                <dd>{couriers} × <span dir="ltr">{formatMoney(plan.price)}</span></dd>
              </div>
            )}
          </dl>
          <p className="flex items-baseline justify-between gap-2 border-t border-line pt-3">
            <span className="font-semibold">الإجمالي</span>
            <span className="text-2xl font-extrabold" dir="ltr">{free ? 'مجانًا' : formatMoney(total)}</span>
          </p>

          {error && <p className="rounded-btn bg-danger-soft p-2 text-sm text-danger" role="alert">{error}</p>}

          <button type="submit" className="btn btn-masar-primary w-full" disabled={busy}>
            {busy ? 'بندفع…' : free ? 'فعّل الباقة' : <><i className="bi bi-lock-fill" aria-hidden="true" />ادفع <span dir="ltr">{formatMoney(total)}</span></>}
          </button>
          <Link to="/pricing" className={`btn btn-masar-outline w-full ${busy ? 'pointer-events-none opacity-60' : ''}`}>إلغاء</Link>
          <p className="masar-meta"><i className="bi bi-info-circle me-1" aria-hidden="true" />دفع تجريبي: مفيش فلوس حقيقية بتتسحب، وبيانات الدفع مابتتبعتش لأي مكان.</p>
        </aside>
      </div>
    </form>
  );
}
