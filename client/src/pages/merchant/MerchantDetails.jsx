// OWNER: Member 1 — Merchant. «بياناتك» on the checkout page: shows the merchant's details, lets them
// edit name / phone / address (PATCH /merchants/me accepts only those), and asks them to confirm.
// Email and governorate come from the account, so only ops can change them.
// It sits inside the checkout <form>, so it uses no <form> of its own: Enter in a field saves.
import { useState } from 'react';
import { api, session } from '../../shared/api.js';
import { governorateName } from '../../shared/governorates.js';
import { friendlyError } from './friendlyError.js';

const digits = (s) => String(s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');

function check(f) {
  const e = {};
  if (f.name.trim().length < 2) e.name = 'اكتب اسم المحل';
  else if (f.name.trim().length > 80) e.name = 'الاسم طويل، 80 حرف بالكتير';
  if (!/^01[0125]\d{8}$/.test(digits(f.phone))) e.phone = 'رقم موبايل مصري 11 رقم، بيبدأ بـ 01';
  if (f.address.trim().length < 5) e.address = 'اكتب العنوان بالتفصيل';
  else if (f.address.trim().length > 160) e.address = 'العنوان طويل، 160 حرف بالكتير';
  return e;
}

export default function MerchantDetails({ merchant, editing, onEditing, confirmed, onConfirmed, tried, busy, onSaved }) {
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState(null);
  const locked = busy || saving;

  function start() {
    setForm({ name: merchant.name || '', phone: merchant.phone || '', address: merchant.address || '' });
    setErrors({}); setNote(null);
    onConfirmed(false); // changed details need confirming again
    onEditing(true);
  }
  function cancel() { onEditing(false); setErrors({}); setNote(null); }

  async function save() {
    const e = check(form);
    setErrors(e);
    if (Object.keys(e).length) return;
    const changes = { name: form.name.trim(), phone: digits(form.phone), address: form.address.trim() };
    if (changes.name === merchant.name && changes.phone === merchant.phone && changes.address === merchant.address) { cancel(); return; }
    setSaving(true); setNote(null);
    try {
      const updated = await api.updateMyMerchant(changes);
      onSaved({ ...merchant, ...changes, ...updated });
      onEditing(false);
      setNote({ ok: true, text: 'بياناتك اتحفظت.' });
    } catch (err) {
      setNote({ ok: false, text: friendlyError(err.message) });
    } finally {
      setSaving(false);
    }
  }

  const field = (k, label, extra = {}) => (
    <div className={k === 'address' ? 'sm:col-span-2' : ''}>
      <label htmlFor={`det-${k}`} className="label">{label}</label>
      <input
        id={`det-${k}`} className="input" value={form[k]} disabled={locked}
        onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }}
        aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `det-${k}-err` : undefined}
        {...extra}
      />
      {errors[k] && <p id={`det-${k}-err`} className="mt-1 text-xs text-danger" role="alert">{errors[k]}</p>}
    </div>
  );

  return (
    <section className="card grid gap-3 p-5" aria-labelledby="pay-details">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="pay-details" className="text-lg">بياناتك</h2>
        {!editing && (
          <button type="button" className="btn btn-masar-outline min-h-9" onClick={start} disabled={busy}>
            <i className="bi bi-pencil" aria-hidden="true" />تعديل البيانات
          </button>
        )}
      </div>

      {editing ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {field('name', 'اسم المحل', { autoComplete: 'organization', maxLength: 80 })}
          {field('phone', 'الموبايل', { inputMode: 'tel', dir: 'ltr', autoComplete: 'tel', placeholder: '01xxxxxxxxx' })}
          {field('address', 'العنوان', { autoComplete: 'street-address', maxLength: 160 })}
          <p className="masar-meta sm:col-span-2">الإيميل والمحافظة مرتبطين بحسابك، ولو عايز تغيّرهم راسل العمليات من لوحة التاجر.</p>
          <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
            <button type="button" className="btn btn-masar-outline" onClick={cancel} disabled={locked}>إلغاء</button>
            <button type="button" className="btn btn-masar-primary" onClick={save} disabled={locked}>{saving ? 'بنحفظ…' : 'احفظ البيانات'}</button>
          </div>
          {tried && <p className="text-xs text-danger sm:col-span-2" role="alert">احفظ بياناتك الأول قبل الدفع.</p>}
        </div>
      ) : (
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <div><dt className="text-muted">اسم المحل</dt><dd className="font-semibold">{merchant.name}</dd></div>
          <div><dt className="text-muted">الموبايل</dt><dd className="font-semibold"><span dir="ltr">{merchant.phone || '—'}</span></dd></div>
          <div><dt className="text-muted">الإيميل</dt><dd className="break-all font-semibold"><span dir="ltr">{session.user?.email || '—'}</span></dd></div>
          <div><dt className="text-muted">المحافظة</dt><dd className="font-semibold">{governorateName(merchant.governorate)}</dd></div>
          <div className="sm:col-span-2"><dt className="text-muted">العنوان</dt><dd className="font-semibold">{merchant.address || '—'}</dd></div>
        </dl>
      )}

      {note && <p className={`rounded-btn p-2 text-sm ${note.ok ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'}`} role={note.ok ? 'status' : 'alert'}>{note.text}</p>}

      {!editing && (
        <>
          <label className={`flex items-start gap-2 rounded-btn p-3 text-sm ${tried && !confirmed ? 'bg-danger-soft' : 'bg-page'}`}>
            <input type="checkbox" className="mt-1 size-4 accent-primary" checked={confirmed} onChange={(e) => onConfirmed(e.target.checked)} disabled={busy} />
            <span>البيانات دي صح، والفاتورة تطلع بيها.</span>
          </label>
          {tried && !confirmed && <p className="-mt-1 text-xs text-danger" role="alert">أكّد بياناتك الأول.</p>}
        </>
      )}
    </section>
  );
}
