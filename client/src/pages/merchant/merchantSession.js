// OWNER: Member 1 — Merchant. Hooks behind MerchantShell.jsx (kept apart so fast refresh works there).
import { createContext, useContext, useSyncExternalStore } from 'react';
import { session } from '../../shared/api.js';

export const THEME_KEY = 'masar.merchantTheme';
export const ThemeContext = createContext({ dark: false, toggle: () => {} });
export const useMerchantTheme = () => useContext(ThemeContext);

export function firstTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch { /* storage blocked */ }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

// '' when signed out, otherwise the role. api.js clears the session on a 401 without any event,
// so this also checks every few seconds and when the tab comes back into view.
function subscribe(onChange) {
  const id = setInterval(onChange, 3000);
  window.addEventListener('storage', onChange);
  window.addEventListener('focus', onChange);
  document.addEventListener('visibilitychange', onChange);
  return () => {
    clearInterval(id);
    window.removeEventListener('storage', onChange);
    window.removeEventListener('focus', onChange);
    document.removeEventListener('visibilitychange', onChange);
  };
}
const currentRole = () => (session.token ? session.user?.role || '' : '');
export const useSignedInRole = () => useSyncExternalStore(subscribe, currentRole);
