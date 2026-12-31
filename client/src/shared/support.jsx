// Merchant ↔ operations messages (GET/POST /support). Used by the merchant's chat panel and the operations inbox.
import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { formatDate } from './format.js';

export const SUPPORT_TYPE = { QUESTION: 'استفسار', ORDER: 'طلب', COMPLAINT: 'شكوى' };
export const SUPPORT_STATUS = {
  OPEN: { text: 'مستنية رد العمليات', tone: 'bg-warning-soft text-ink' },
  ANSWERED: { text: 'اترد عليها', tone: 'bg-success-soft text-success' },
  CLOSED: { text: 'اتقفلت', tone: 'bg-page text-muted' },
};

export function useSupport(pollMs) {
  const [threads, setThreads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const refresh = useCallback(async () => {
    try { setThreads(await api.supportThreads()); setError(null); } catch (e) { setError(e.message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { refresh(); const t = setInterval(refresh, pollMs); return () => clearInterval(t); }, [refresh, pollMs]);
  const put = (t) => setThreads((l) => [t, ...l.filter((x) => x.id !== t.id)]);
  return {
    threads, loading, error, refresh, unread: threads.filter((t) => t.unread).length,
    start: async (form) => { const t = await api.startSupport(form); put(t); return t; },
    reply: async (id, text) => put(await api.replySupport(id, text)),
    setStatus: async (id, status) => put(await api.setSupportStatus(id, status)),
    read: (id) => { setThreads((l) => l.map((t) => (t.id === id ? { ...t, unread: false } : t))); api.readSupport(id).catch(() => { /* counted again on the next refresh */ }); },
  };
}

export function SupportChip({ status }) {
  const s = SUPPORT_STATUS[status];
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${s.tone}`}>{s.text}</span>;
}

// `me` is 'merchant' or 'operations': my messages sit on my side in the primary color.
export function Messages({ thread, me }) {
  return (
    <ol className="grid gap-3">
      {thread.messages.map((m) => {
        const mine = m.from === me;
        return (
          <li key={m.id} className={`max-w-[85%] rounded-card px-3 py-2 ${mine ? 'justify-self-start bg-primary text-white' : 'justify-self-end border border-line bg-page'}`}>
            {!mine && <p className="text-xs font-bold text-primary">{m.from === 'operations' ? 'العمليات' : thread.merchantName}</p>}
            <p className="whitespace-pre-wrap break-words">{m.text}</p>
            <p className={`mt-1 text-xs ${mine ? 'text-white/75' : 'text-muted'}`} dir="ltr">{formatDate(m.createdAt)}</p>
          </li>
        );
      })}
    </ol>
  );
}

export function ReplyBox({ id, label, onSend, children }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function submit(e) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true); setError(false);
    try { await onSend(text.trim()); setText(''); } catch { setError(true); } finally { setBusy(false); }
  }
  return (
    <form className="grid gap-2 border-t border-line p-4" onSubmit={submit}>
      {children}
      <div className="flex items-end gap-2">
        <label htmlFor={id} className="sr-only">{label}</label>
        <textarea id={id} className="input min-h-11 flex-1" rows={2} maxLength={1000} placeholder={label} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) submit(e); }} />
        <button type="submit" className="btn btn-masar-primary min-h-11" disabled={busy || !text.trim()} aria-label="ابعت"><i className="bi bi-send" aria-hidden="true" /></button>
      </div>
      {error && <p className="text-xs text-danger" role="alert">الرسالة ماوصلتش. جرّب تاني.</p>}
    </form>
  );
}
