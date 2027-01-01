// OWNER: Member 1 — Merchant. Wraps every merchant page (dashboard, products, plans, checkout):
// 1) Guard: only a signed-in merchant sees the page. If the session ends while the page is open
//    (sign-out in another tab, or the server answered 401 and api.js cleared it), it goes to /login.
// 2) Light / dark: the choice is saved on this device. App.jsx keeps <html> light outside the
//    operations room, so the theme is set on this wrapper instead; the tokens in masar-theme.css
//    (bg-page, bg-card, text-ink…) and `dark:` classes follow it by themselves.
import { useCallback, useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { THEME_KEY, ThemeContext, firstTheme, useMerchantTheme, useSignedInRole } from './merchantSession.js';
import './merchant-theme.css';

export default function MerchantShell({ children, guard = true }) {
  const role = useSignedInRole();
  const { pathname } = useLocation();
  const [theme, setTheme] = useState(firstTheme);
  const dark = theme === 'dark';
  const toggle = useCallback(() => setTheme((t) => (t === 'dark' ? 'light' : 'dark')), []);

  useEffect(() => {
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* storage blocked */ }
  }, [theme]);

  if (guard && role !== 'merchant') return <Navigate to="/login/merchant" replace state={{ from: pathname }} />;

  return (
    <ThemeContext.Provider value={{ dark, toggle }}>
      {/* The negative margin covers the padding of <main> in App.jsx, so the dark page reaches its edges */}
      <div data-theme={theme} className="masar-merchant -m-4 min-h-dvh bg-page p-4 text-ink lg:-m-6 lg:p-6">
        {children}
      </div>
    </ThemeContext.Provider>
  );
}

export function ThemeToggle() {
  const { dark, toggle } = useMerchantTheme();
  const label = dark ? 'الوضع الفاتح' : 'الوضع الغامق';
  return (
    <button type="button" className="btn btn-masar-outline min-h-10 px-3" onClick={toggle} aria-pressed={dark} title={label}>
      <i className={`bi ${dark ? 'bi-sun' : 'bi-moon-stars'}`} aria-hidden="true" />
      <span className="sr-only sm:not-sr-only">{label}</span>
    </button>
  );
}
