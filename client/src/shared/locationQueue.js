// Courier location that survives a lost connection: the latest point is kept in the
// browser and sent when the phone is back online. Points older than 2 minutes are dropped,
// because dispatch would treat them as the courier's current position.
import { api } from './api.js';

const KEY = 'wasel.pendingLocation';
const MAX_AGE_MS = 120000;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const write = (v) => { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch { /* ignore */ } };

async function flush() {
  const pending = read();
  if (!pending) return true;
  if (Date.now() - pending.at > MAX_AGE_MS) { write(null); return true; }
  try {
    await api.setMyLocation(pending.location);
    if (read()?.at === pending.at) write(null); // a newer point may have arrived meanwhile
    return true;
  } catch (e) {
    if (e.status >= 400 && e.status < 500) write(null); // the server refused it: retrying will not help
    return false;
  }
}

// Returns true when sent, false when kept for later.
export const sendLocation = (location) => { write({ location, at: Date.now() }); return flush(); };

// Call once in the courier app; returns the cleanup function for useEffect.
export function startLocationSync() {
  window.addEventListener('online', flush);
  flush();
  return () => window.removeEventListener('online', flush);
}
