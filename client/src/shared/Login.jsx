// OWNER: Team Leader — shared sign-in used by every part.
// Demo accounts (password Demo@1234) let each member test their screen in one click.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from './api.js';

const DEMO = [
  ['العمليات', [['غرفة العمليات', 'admin']]],
  ['التجار', [['القاهرة', 'merchant1'], ['الإسكندرية', 'merchant3'], ['بورسعيد', 'merchant4'], ['الشرقية', 'merchant5'], ['الأقصر', 'merchant6']]],
  ['المناديب', [['القاهرة', 'courier1'], ['الإسكندرية', 'courier4'], ['بورسعيد', 'courier6'], ['الشرقية', 'courier8'], ['الأقصر', 'courier10']]],
];
const HOME = { merchant: '/merchant', courier: '/courier', admin: '/ops' };

export default function Login() {
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function signIn(e, p) {
    setBusy(true);
    setError(null);
    try {
      const user = await api.login(e, p);
      nav(HOME[user.role] || '/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card mt-4 p-6">
      <h1 className="mb-4">الدخول</h1>
      <form onSubmit={(e) => { e.preventDefault(); signIn(email, password); }}>
        <label className="label" htmlFor="email">الإيميل</label>
        <input id="email" className="input mb-4" dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        <label className="label" htmlFor="password">كلمة السر</label>
        <input id="password" className="input mb-4" dir="ltr" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        <button type="submit" className="btn btn-masar-primary btn-touch w-full" disabled={busy}>{busy ? 'جاري الدخول…' : 'دخول'}</button>
        {error && <p className="error mt-4" role="alert">{error}</p>}
      </form>
      <h2 className="mt-6 mb-2">حسابات التجربة</h2>
      {DEMO.map(([group, accounts]) => (
        <div key={group} className="mb-4">
          <div className="masar-meta mb-1">{group}</div>
          <div className="flex flex-wrap gap-2">
            {accounts.map(([label, user]) => (
              <button key={user} type="button" className="btn btn-masar-outline" disabled={busy} onClick={() => signIn(`${user}@demo.local`, 'Demo@1234')}>{label}</button>
            ))}
          </div>
        </div>
      ))}
      <Link className="btn btn-masar-outline" to="/track/ord-1006">تتبع طلب تجريبي</Link>
    </section>
  );
}
