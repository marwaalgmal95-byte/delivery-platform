// OWNER: Member 1 — Merchant. "طلب جديد" form: create the order, then hand it to the nearest courier.
// Field rules match the API (server/src/routes/orders.js); the server stays the final judge,
// and its error.details are shown under each field.
// Picked products fill the amount (goods only: the customer pays the delivery fee on top, so
// adding it here would charge it twice) and are written into the notes for the courier.
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../shared/api.js';
import { formatMoney } from '../../shared/format.js';
import LocationPicker from './LocationPicker.jsx';
import { friendlyError } from './friendlyError.js';
import ProductPicker from './ProductPicker.jsx';
import { useCatalog } from './useCatalog.js';
import { blockedByError, blockedText } from './points.js';
import { PAYMENT } from './payment.js';

const EMPTY = { customerName: '', customerPhone: '', customerPhoneAlt: '', address: '', amount: '', notes: '', paymentMethod: 'CASH' };

// Arabic-Indic digits (٠١٢) → 0-9, then drop spaces and dashes, like the API does.
const toLatin = (s) => s.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const cleanPhone = (s) => toLatin(s).replace(/[\s-]/g, '');
const PHONE = /^\+?[0-9]{8,15}$/;
const NOTES_MAX = 300; // the API's limit

// Arabic messages for the API's English ones, per field.
const SERVER_MSG = {
  customerName: 'اكتب اسم العميل (لحد 80 حرف).',
  customerPhone: 'رقم التليفون لازم يكون من 8 لـ15 رقم.',
  customerPhoneAlt: 'التليفون التاني لازم يكون رقم صحيح ومختلف عن الأول.',
  address: 'اكتب العنوان (لحد 200 حرف).',
  amount: 'المبلغ لازم يكون رقم صفر أو أكتر.',
  notes: 'الملاحظات لحد 300 حرف.',
  location: 'الموقع على الخريطة مش مظبوط.',
};

function validate(f) {
  const e = {};
  if (!f.customerName.trim()) e.customerName = 'اكتب اسم العميل.';
  const p1 = cleanPhone(f.customerPhone);
  const p2 = cleanPhone(f.customerPhoneAlt);
  if (!p1) e.customerPhone = 'اكتب رقم تليفون العميل.';
  else if (!PHONE.test(p1)) e.customerPhone = SERVER_MSG.customerPhone;
  if (!p2) e.customerPhoneAlt = 'اكتب رقم تاني للعميل.';
  else if (!PHONE.test(p2)) e.customerPhoneAlt = 'رقم التليفون لازم يكون من 8 لـ15 رقم.';
  else if (p1 && p1 === p2) e.customerPhoneAlt = 'الرقم التاني لازم يكون مختلف عن الأول.';
  if (!f.address.trim()) e.address = 'اكتب عنوان التوصيل.';
  const amount = Number(toLatin(f.amount));
  if (f.amount.trim() === '') e.amount = 'اختار المنتجات أو اكتب مبلغ الطلب.';
  else if (Number.isNaN(amount) || amount < 0) e.amount = SERVER_MSG.amount;
  if (f.notes.length > NOTES_MAX) e.notes = `المنتجات والملاحظات مع بعض أطول من ${NOTES_MAX} حرف. قلّل الملاحظات.`;
  return e;
}

function Field({ id, label, error, children }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      {children}
      {error && <p id={`${id}-error`} className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

// Cash or card. Card = paid before delivery, so the courier collects nothing.
function PaymentChoice({ value, onChange }) {
  return (
    <fieldset>
      <legend className="label">طريقة الدفع</legend>
      <div className="grid grid-cols-2 gap-2">
        {Object.entries(PAYMENT).map(([id, p]) => (
          <label key={id} className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-btn border-2 px-3 font-semibold transition-colors has-focus-visible:outline-3 has-focus-visible:outline-primary ${value === id ? 'border-primary bg-info-soft text-primary' : 'border-line hover:border-primary/60'}`}>
            <input type="radio" name="order-payment" value={id} checked={value === id} onChange={() => onChange(id)} className="sr-only" />
            <i className={`bi ${p.icon} text-lg`} aria-hidden="true" />{p.long}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// What the customer pays, and what the courier collects (nothing when paid by card).
function TotalLine({ amount, quote, card }) {
  const goods = Number(toLatin(amount));
  if (amount.trim() === '' || Number.isNaN(goods) || goods < 0) return null;
  const fee = quote && !quote.error ? quote.deliveryFee : null;
  return (
    <div className="flex items-center justify-between gap-2 rounded-btn bg-page px-3 py-2">
      <span className="text-muted">{card ? 'العميل دفع للمنصة بالفيزا' : 'المندوب هيحصّل كاش ويحوّله للمنصة'}</span>
      <span className="text-end">
        <strong>{fee == null ? `${formatMoney(goods)} + التوصيل` : formatMoney(goods + fee)}</strong>
        <span className="masar-meta block">
          {fee == null ? 'حدد الموقع عشان نحسب التوصيل' : card ? 'المبلغ + التوصيل · المندوب مش هيحصّل حاجة' : 'المبلغ + رسوم التوصيل'}
        </span>
        <span className="masar-meta block">في الحالتين فلوسك بتوصلك من المنصة</span>
      </span>
    </div>
  );
}

export default function NewOrderForm({ merchant, onCreated }) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { tone: 'success' | 'warning' | 'danger', text, planLimit? }
  const [location, setLocation] = useState(null);
  const [quote, setQuote] = useState(null); // { deliveryFee, distanceKm, currency } | { error }
  const [quoting, setQuoting] = useState(false);
  const lastPick = useRef(0); // ignore an older quote that arrives after a newer pick
  const catalog = useCatalog();
  const [qty, setQty] = useState({}); // productId → how many

  // Products picked → amount and the line for the courier.
  const picked = catalog.items.filter((p) => qty[p.id] > 0);
  const fromProducts = picked.length > 0;
  const itemsTotal = Math.round(picked.reduce((sum, p) => sum + p.price * qty[p.id], 0) * 100) / 100;
  const itemsLine = picked.map((p) => `${qty[p.id]}× ${p.name}`).join('، ');
  const amountValue = fromProducts ? String(itemsTotal) : form.amount;
  const notesValue = [itemsLine && `الطلب: ${itemsLine}`, form.notes.trim()].filter(Boolean).join(' — ');
  const pickQty = (id, n) => {
    setQty((q) => ({ ...q, [id]: n }));
    if (errors.amount || errors.notes) setErrors((e) => ({ ...e, amount: undefined, notes: undefined }));
  };

  // The server sets the fee; we only preview it: 25 for the first 5 km, then 3 per started km.
  async function pickLocation(loc) {
    setLocation(loc);
    if (errors.location) setErrors((e) => ({ ...e, location: undefined }));
    const n = ++lastPick.current;
    setQuoting(true);
    try {
      const q = await api.quoteOrder(loc);
      if (n === lastPick.current) setQuote(q);
    } catch (err) {
      if (n === lastPick.current) setQuote({ error: err.message });
    } finally {
      if (n === lastPick.current) setQuoting(false);
    }
  }
  const clearLocation = () => { lastPick.current++; setLocation(null); setQuote(null); setQuoting(false); };

  let feeText = '—'; // the hint under the box says to pick a location
  if (quoting) feeText = 'بنحسب…';
  else if (quote?.error) feeText = 'ماقدرناش نحسبها دلوقتي';
  else if (quote) feeText = formatMoney(quote.deliveryFee);

  const set = (field) => (ev) => {
    setForm((f) => ({ ...f, [field]: ev.target.value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };
  const input = (field, props = {}) => ({
    id: `order-${field}`,
    name: field,
    value: form[field],
    onChange: set(field),
    className: `input ${errors[field] ? 'border-danger' : ''}`,
    'aria-invalid': !!errors[field],
    'aria-describedby': errors[field] ? `order-${field}-error` : undefined,
    ...props,
  });

  async function submit(ev) {
    ev.preventDefault();
    setResult(null);
    const e = validate({ ...form, amount: amountValue, notes: notesValue });
    setErrors(e);
    if (Object.keys(e).length) return;

    setBusy(true);
    let order;
    try {
      order = await api.createOrder({
        customerName: form.customerName.trim(),
        customerPhone: cleanPhone(form.customerPhone),
        customerPhoneAlt: cleanPhone(form.customerPhoneAlt),
        address: form.address.trim(),
        // Products: the server adds up the amount from the store's prices and takes the stock.
        ...(fromProducts ? { items: picked.map((p) => ({ productId: p.id, qty: qty[p.id] })) } : { amount: Number(toLatin(amountValue)) }),
        location: location || undefined,
        notes: notesValue || undefined,
        paymentMethod: form.paymentMethod,
      });
    } catch (err) {
      setBusy(false);
      if (blockedByError(err)) {
        setResult({ tone: 'danger', text: blockedByError(err) });
        onCreated?.(); // reloads the account, so the points card and the lock show up
      } else if (err.code === 'PLAN_LIMIT_REACHED') {
        // details.status is set when the plan isn't active (trial over or cancelled); otherwise the monthly limit is used up
        const why = err.details?.status === 'CANCELLED' ? 'اشتراكك ملغي.' : err.details?.status === 'TRIAL' ? 'التجربة المجانية خلصت.' : 'خلصت طلبات باقتك الشهر ده.';
        setResult({ tone: 'danger', text: why, planLimit: true });
      } else if (err.code === 'OUT_OF_STOCK') {
        catalog.refresh();
        setResult({ tone: 'danger', text: `«${err.details.name}» باقي منه ${err.details.left} بس. قلّل الكمية.` });
      } else if (err.details) {
        setErrors(Object.fromEntries(Object.keys(err.details).map((k) => [k, SERVER_MSG[k] || err.details[k]])));
        setResult({ tone: 'danger', text: 'فيه خانات محتاجة تتصلّح.' });
      } else {
        setResult({ tone: 'danger', text: `الطلب ماتعملش: ${friendlyError(err.message)}` });
      }
      return;
    }

    // The order exists now: clear the form, then try the automatic dispatch.
    setForm(EMPTY);
    setQty({});
    if (fromProducts) catalog.refresh();
    clearLocation();
    onCreated?.(order);
    try {
      await api.dispatchOrder(order.id);
      setResult({ tone: 'success', text: `الطلب ${order.id} اتعمل واتبعت لأقرب مندوب.` });
    } catch (err) {
      setResult(err.code === 'DISPATCH_ESCALATED'
        ? { tone: 'warning', text: `الطلب ${order.id} اتعمل. مفيش مندوب قريب دلوقتي، والعمليات بتتابع.` }
        : { tone: 'warning', text: `الطلب ${order.id} اتعمل، بس التوزيع التلقائي ماتمّش. تقدر توزّعه من جدول الطلبات.` });
    } finally {
      setBusy(false);
      onCreated?.(order); // again, so the table shows the status after dispatch
    }
  }

  const tone = { success: 'bg-success-soft text-success', warning: 'bg-warning-soft text-ink', danger: 'bg-danger-soft text-danger' };

  const blocked = blockedText(merchant?.standing);
  if (blocked) {
    return (
      <div className="grid gap-3">
        <h2>طلب جديد</h2>
        <div className="grid justify-items-center gap-2 rounded-btn bg-danger-soft p-5 text-center text-danger" role="alert">
          <i className="bi bi-lock-fill text-3xl" aria-hidden="true" />
          <p className="font-semibold">{blocked}</p>
        </div>
        <Link to="/merchant?view=rating" className="btn btn-masar-outline">شوف نقاطك</Link>
      </div>
    );
  }

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <h2>طلب جديد</h2>

      <Field id="order-customerName" label="اسم العميل" error={errors.customerName}>
        <input {...input('customerName', { autoComplete: 'off', maxLength: 80 })} />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field id="order-customerPhone" label="التليفون" error={errors.customerPhone}>
          <input {...input('customerPhone', { type: 'tel', inputMode: 'tel', dir: 'ltr', placeholder: '01000000000', className: `input text-end ${errors.customerPhone ? 'border-danger' : ''}` })} />
        </Field>
        <Field id="order-customerPhoneAlt" label="تليفون تاني" error={errors.customerPhoneAlt}>
          <input {...input('customerPhoneAlt', { type: 'tel', inputMode: 'tel', dir: 'ltr', placeholder: '01100000000', className: `input text-end ${errors.customerPhoneAlt ? 'border-danger' : ''}` })} />
        </Field>
      </div>

      <Field id="order-address" label="العنوان" error={errors.address}>
        <input {...input('address', { maxLength: 200 })} />
      </Field>

      <div>
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="label mb-0" id="order-location-label">الموقع على الخريطة</span>
          {location && (
            <button type="button" className="text-xs font-semibold text-primary hover:underline" onClick={clearLocation}>امسح الموقع</button>
          )}
        </div>
        <div role="group" aria-labelledby="order-location-label">
          <LocationPicker value={location} onChange={pickLocation} store={merchant?.location} governorate={merchant?.governorate} />
        </div>
        <p className={`mt-1 text-xs ${errors.location ? 'text-danger' : 'text-muted'}`}>
          {errors.location || (location ? 'تقدر تسحب العلامة الحمرا لو الموقع محتاج يتظبط.' : 'دوس على مكان العميل. العلامة الكحلي هي محلك.')}
        </p>
      </div>

      <ProductPicker catalog={catalog} qty={qty} onQty={pickQty} />

      <div className="grid grid-cols-2 gap-3">
        <Field id="order-amount" label="المبلغ" error={errors.amount}>
          {fromProducts ? (
            <>
              <input id="order-amount" className="input bg-page" value={formatMoney(itemsTotal)} readOnly aria-describedby="order-amount-hint" />
              <p id="order-amount-hint" className="masar-meta mt-1">من المنتجات</p>
            </>
          ) : (
            <input {...input('amount', { inputMode: 'decimal', placeholder: '0' })} />
          )}
        </Field>
        <div>
          <label htmlFor="order-fee" className="label">رسوم التوصيل</label>
          <div className="relative">
            <input id="order-fee" className="input bg-page pe-14 text-muted" value={feeText} readOnly aria-describedby="order-fee-hint" />
            <span className="masar-meta absolute end-3 top-1/2 -translate-y-1/2">تلقائي</span>
          </div>
          <p id="order-fee-hint" className="masar-meta mt-1">
            {quote && !quote.error ? `${quote.distanceKm} كم من المحل` : 'بتتحسب لما تحدد الموقع'}
          </p>
        </div>
      </div>

      <PaymentChoice value={form.paymentMethod} onChange={(paymentMethod) => setForm((f) => ({ ...f, paymentMethod }))} />

      <TotalLine amount={amountValue} quote={quote} card={form.paymentMethod === 'CARD'} />

      <Field id="order-notes" label="ملاحظات للمندوب (اختياري)" error={errors.notes}>
        <textarea {...input('notes', { rows: 2, maxLength: 300 })} />
      </Field>

      {result && (
        <p className={`rounded-btn p-3 ${tone[result.tone]}`} role={result.tone === 'success' ? 'status' : 'alert'}>
          {result.text}
          {result.planLimit && <> <Link to="/pricing" className="font-semibold underline">شوف الباقات</Link></>}
        </p>
      )}

      <button type="submit" className="btn btn-masar-primary btn-touch w-full" disabled={busy}>
        <i className="bi bi-send" aria-hidden="true" />
        {busy ? 'بنبعت الطلب…' : 'إرسال وتوزيع تلقائي للمندوب'}
      </button>
    </form>
  );
}
