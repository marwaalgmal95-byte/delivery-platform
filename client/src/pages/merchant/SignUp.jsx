// OWNER: Member 1 — Merchant. /signup: a new shop opens its account and lands on its dashboard with a 14-day free trial.
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api, session } from '../../shared/api.js';
import AuthShell, { Field, PasswordField, authError, latinDigits } from '../../shared/AuthShell.jsx';
import { GOVERNORATES } from '../../shared/governorates.js';

const EMPTY = { businessName: '', name: '', phone: '', governorate: '', address: '', email: '', password: '' };
const RULES = {
  businessName: (v) => (v.trim() ? '' : 'اكتب اسم المحل.'),
  name: (v) => (v.trim() ? '' : 'اكتب اسمك.'),
  phone: (v) => (/^01[0125]\d{8}$/.test(v) ? '' : 'اكتب رقم موبايل مصري من 11 رقم.'),
  governorate: (v) => (v ? '' : 'اختار المحافظة.'),
  email: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? '' : 'اكتب إيميل صحيح.'),
  password: (v) => (v.length >= 8 ? '' : 'كلمة السر 8 حروف أو أرقام على الأقل.'),
};

export default function SignUp() {
  const nav = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  if (session.token && session.user?.role === 'merchant' && !busy) return <Navigate to="/merchant" replace />;

  const field = (k) => ({
    id: `signup-${k}`, value: form[k], error: errors[k],
    onChange: (e) => { const v = k === 'phone' ? latinDigits(e.target.value).replace(/\D/g, '') : e.target.value; setForm((f) => ({ ...f, [k]: v })); setErrors((x) => ({ ...x, [k]: '' })); },
  });

  async function submit(e) {
    e.preventDefault();
    const found = Object.fromEntries(Object.entries(RULES).map(([k, rule]) => [k, rule(form[k])]).filter(([, m]) => m));
    setErrors(found);
    setProblem('');
    const first = Object.keys(found)[0];
    if (first) return document.getElementById(`signup-${first}`)?.focus();
    setBusy(true);
    try {
      await api.register({ ...form, email: form.email.trim() });
      nav('/merchant', { replace: true });
    } catch (err) {
      if (err.code === 'EMAIL_TAKEN') setErrors({ email: 'الإيميل ده عليه حساب. ادخل بيه، أو اكتب إيميل تاني.' });
      else if (err.details) setErrors(Object.fromEntries(Object.keys(err.details).map((k) => [k, 'راجع الخانة دي.'])));
      else setProblem(authError(err));
      setBusy(false);
    }
  }

  return (
    <AuthShell active="merchant" title="محلك يوصّل من النهارده" text="أول 14 يوم مجانًا، ومن غير بيانات دفع.">
      <h1>افتح حساب لمحلك</h1>
      <p className="mt-1 mb-5 text-muted">أول 14 يوم مجانًا، وبتدخل لوحتك على طول.</p>
      <form className="grid gap-4" onSubmit={submit} noValidate>
        <Field label="اسم المحل" maxLength={80} autoComplete="organization" {...field('businessName')} />
        <Field label="اسمك" maxLength={80} autoComplete="name" {...field('name')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="الموبايل" type="tel" inputMode="numeric" maxLength={11} dir="ltr" autoComplete="tel" {...field('phone')} />
          <Field id="signup-governorate" label="المحافظة" error={errors.governorate}>
            <select className={`input min-h-12 ${errors.governorate ? 'border-danger' : ''}`} aria-invalid={!!errors.governorate} {...(({ id, value, onChange }) => ({ id, value, onChange }))(field('governorate'))}>
              <option value="">اختار</option>
              {GOVERNORATES.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </Field>
        </div>
        <Field label="عنوان المحل (اختياري)" maxLength={160} autoComplete="street-address" {...field('address')} />
        <Field label="الإيميل" type="email" dir="ltr" autoComplete="email" {...field('email')} />
        <PasswordField label="كلمة السر" autoComplete="new-password" hint="8 حروف أو أرقام على الأقل." show={show} onToggle={() => setShow((v) => !v)} {...field('password')} />
        {problem && <p className="rounded-btn bg-danger-soft px-3 py-2 text-[#991B1B]" role="alert">{problem}</p>}
        <button type="submit" className="btn btn-masar-primary btn-touch" disabled={busy}>{busy ? 'بنفتح حسابك…' : 'افتح الحساب'}</button>
      </form>
      <p className="mt-5 text-center text-muted">عندك حساب؟ <Link className="font-bold text-primary-hover underline" to="/login/merchant">ادخل</Link></p>
    </AuthShell>
  );
}
