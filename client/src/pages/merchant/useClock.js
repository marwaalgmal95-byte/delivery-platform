// OWNER: Member 1 — Merchant. "Now" that moves on its own, so the timers in the table count up.
import { useEffect, useState } from 'react';

export function useClock(everyMs = 30000) {
  const [now, setNow] = useState(() => new Date().toISOString());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date().toISOString()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}
