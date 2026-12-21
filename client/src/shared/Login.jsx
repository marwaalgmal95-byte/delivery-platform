// OWNER: Team Leader — shared sign-in used by every part.
// Demo accounts (password Demo@1234) let each member test their screen in one click.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api.js';

const DEMO = [
  { label: 'Merchant · Al Noor', email: 'merchant1@demo.local', to: '/merchant' },
  { label: 'Merchant · Green Market', email: 'merchant2@demo.local', to: '/merchant' },
  { label: 'Courier · Ahmed', email: 'courier1@demo.local', to: '/courier' },
  { label: 'Courier · Omar', email: 'courier2@demo.local', to: '/courier' },
  { label: 'Ops admin', email: 'admin@demo.local', to: '/ops' },
];
const HOME = { merchant: '/merchant', courier: '/courier', admin: '/ops' };

export default function Login() {
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function signIn(e, p, to) {
    setBusy(true);
    setError(null);
    try {
      const user = await api.login(e, p);
      nav(to || HOME[user.role] || '/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section style={{ maxWidth: 420 }}>
      <h1>Sign in</h1>
      <form onSubmit={(e) => { e.preventDefault(); signIn(email, password); }} style={{ display: 'grid', gap: 12 }}>
        <label>Email<br /><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></label>
        <label>Password<br /><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></label>
        <button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        {error && <p className="error" role="alert">{error}</p>}
      </form>
      <h2 style={{ fontSize: 16, marginTop: 24 }}>Demo accounts</h2>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {DEMO.map((d) => (
          <button key={d.email} type="button" disabled={busy} onClick={() => signIn(d.email, 'Demo@1234', d.to)}>{d.label}</button>
        ))}
      </div>
    </section>
  );
}
