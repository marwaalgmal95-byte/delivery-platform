// OWNER: Team Leader — one sign-in page per person: /login/merchant, /login/courier, /login/customer, /login/ops.
// Customers have no account: they open their order with its number or link.
import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, session } from './api.js';
import AuthShell, { Field, PasswordField, authError } from './AuthShell.jsx';

const HOME = { merchant: '/merchant', courier: '/courier', admin: '/ops' };
const PAGE_OF = { merchant: 'merchant', courier: 'courier', admin: 'ops' };
const TABS = [['merchant', 'تاجر', 'bi-shop'], ['courier', 'مندوب', 'bi-truck'], ['customer', 'عميل', 'bi-house-door']];
const PAGES = {
  merchant: { role: 'merchant', heading: 'دخول التجار', title: 'ابعت طلباتك وتابعها لحد باب العميل', text: 'طلب جديد في أقل من دقيقة، وأقرب مندوب بيجيله لوحده، ومستحقاتك قدامك أول بأول.' },
  courier: { role: 'courier', heading: 'دخول المناديب', title: 'طلبات قريبة منك، وأرباحك قدامك', text: 'اقبل الطلب، وشوف الطريق، وسلّم. ولو الطلب رجع بتتعوّض بـ3 طلبات من غير رسوم.' },
  customer: { heading: 'تتبع طلبك', title: 'اعرف طلبك وصل فين', text: 'من غير حساب ولا تطبيق. افتح اللينك اللي المحل بعتهولك.' },
  ops: { role: 'admin', heading: 'دخول فريق العمليات', title: 'كل الطلبات والمناديب في شاشة واحدة', text: 'الصفحة دي لفريق مسار بس.' },
};

function SignIn({ page }) {
  const nav = useNavigate();
  const from = useLocation().state?.from;
  const [form, setForm] = useState({ email: '', password: '' });
  const [show, setShow] = useState(false);
  const [error, setError] = useState(null); // text, or { page } when the account belongs to another page
  const [busy, setBusy] = useState(false);
  const { role } = PAGES[page];
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    if (!form.email.trim() || !form.password) return setError('اكتب الإيميل وكلمة السر.');
    setBusy(true);
    setError(null);
    try {
      const user = await api.login(form.email.trim(), form.password);
      if (user.role !== role) {
        api.logout();
        setError({ page: PAGE_OF[user.role] });
      } else nav(from?.startsWith(HOME[role]) ? from : HOME[role], { replace: true });
    } catch (err) {
      setError(authError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <Field id="login-email" label="الإيميل" type="email" dir="ltr" autoComplete="username" value={form.email} onChange={set('email')} />
      <PasswordField id="login-password" label="كلمة السر" autoComplete="current-password" value={form.password} onChange={set('password')} show={show} onToggle={() => setShow((v) => !v)} />
      {error && (
        <p className="rounded-btn bg-danger-soft px-3 py-2 text-[#991B1B]" role="alert">
          {typeof error === 'string' ? error : <>الحساب ده مش من هنا. ادخل من <Link className="font-bold underline" to={`/login/${error.page}`}>{PAGES[error.page].heading}</Link>.</>}
        </p>
      )}
      <button type="submit" className="btn btn-masar-primary btn-touch" disabled={busy}>{busy ? 'بندخّلك…' : 'دخول'}</button>
    </form>
  );
}

function FindOrder() {
  const nav = useNavigate();
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  function submit(e) {
    e.preventDefault();
    const key = value.trim().split(/[?#]/)[0].split('/').filter(Boolean).at(-1);
    if (key) nav(`/track/${encodeURIComponent(key)}`);
    else setError('اكتب رقم الطلب أو الصق اللينك.');
  }
  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <Field id="track-key" label="رقم الطلب أو لينك التتبع" dir="ltr" autoComplete="off" value={value} onChange={(e) => { setValue(e.target.value); setError(''); }} error={error} hint="اللينك بيوصلك من المحل في رسالة." />
      <button type="submit" className="btn btn-masar-primary btn-touch">اعرف طلبي فين</button>
    </form>
  );
}

const FOOT = {
  merchant: ['لسه معندكش حساب؟', 'افتح حساب لمحلك', '/signup'],
  courier: ['عايز تشتغل معانا؟', 'قدّم كمندوب', '/join'],
  customer: ['عندك عفش أو بضاعة؟', 'اطلب عربية نقل', '/vehicle'],
};

export default function Login() {
  const { page = 'merchant' } = useParams();
  const user = session.token ? session.user : null;
  // The free server sleeps. Waking it now means it is ready by the time the form is filled.
  useEffect(() => { api.health().catch(() => { /* the form shows its own error */ }); }, []);

  const info = PAGES[page];
  if (!info) return <Navigate to="/login/merchant" replace />;
  if (user && page !== 'customer' && HOME[user.role]) return <Navigate to={HOME[user.role]} replace />;
  const foot = FOOT[page];
  return (
    <AuthShell active={page} title={info.title} text={info.text}>
      {page !== 'ops' && (
        <nav className="mb-6 grid grid-cols-3 gap-1 rounded-btn bg-page p-1" aria-label="إنت مين؟">
          {TABS.map(([id, label, icon]) => (
            <Link key={id} to={`/login/${id}`} replace aria-current={id === page ? 'page' : undefined} className={`btn min-h-11 ${id === page ? 'bg-card text-ink shadow-card' : 'text-muted hover:text-ink'}`}>
              <i className={`bi ${icon}`} aria-hidden="true" />{label}
            </Link>
          ))}
        </nav>
      )}
      <h1 className="mb-5">{info.heading}</h1>
      {page === 'customer' ? <FindOrder /> : <SignIn key={page} page={page} />}
      {foot && <p className="mt-5 text-center text-muted">{foot[0]} <Link className="font-bold text-primary-hover underline" to={foot[2]}>{foot[1]}</Link></p>}
      <p className="mt-5 border-t border-line pt-4 text-center text-xs">
        {page === 'ops' ? <Link className="text-muted hover:text-ink" to="/login/merchant">ارجع لدخول التجار والمناديب</Link> : <Link className="text-muted hover:text-ink" to="/login/ops">دخول فريق العمليات</Link>}
      </p>
    </AuthShell>
  );
}
