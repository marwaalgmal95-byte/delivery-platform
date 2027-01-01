// OWNER: Member 1 — Merchant. What this merchant sent to operations (GET /complaints/mine), newest first,
// plus Arabic labels. Operations answer with `resolution` when they close one.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../shared/api.js';

export const CATEGORY = {
  DELAY: 'تأخير',
  DAMAGED: 'حاجة اتبهدلت أو اتكسرت',
  BEHAVIOUR: 'سلوك',
  PAYMENT: 'فلوس أو تحصيل',
  WRONG_ITEM: 'صنف غلط',
  OTHER: 'حاجة تانية',
  PREP_DELAY: 'تأخير في التحضير',
  MISSING_ITEMS: 'الطلب جه ناقص',
  BAD_TASTE: 'سوء طعم',
};

export const STATUS = {
  OPEN: { text: 'اتبعتت', tone: 'bg-info-soft text-info' },
  IN_REVIEW: { text: 'بتتراجع', tone: 'bg-warning-soft text-ink' },
  RESOLVED: { text: 'اتحلّت', tone: 'bg-success-soft text-success' },
  REJECTED: { text: 'اترفضت', tone: 'bg-danger-soft text-danger' },
};

export function useMyComplaints(pollMs) {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const rows = await api.myComplaints();
      setList([...rows].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))));
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    if (!pollMs) return undefined;
    const t = setInterval(refresh, pollMs);
    return () => clearInterval(t);
  }, [refresh, pollMs]);

  const send = async (form) => {
    const doc = await api.fileComplaint(form);
    setList((l) => [doc, ...l]);
    return doc;
  };

  return { list, loading, error, refresh, send };
}
