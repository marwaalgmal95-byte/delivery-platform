// OWNER: Member 1 — Merchant. "راسل العمليات": a message box to operations.
// The API has no chat, so each message is a complaint to the platform (POST /complaints,
// againstRole 'platform', category OTHER); operations answer in its `resolution`.
// Shown as a conversation, refreshed every 20 s while open.
import { useEffect, useRef, useState } from 'react';
import { formatDate } from '../../shared/format.js';
import { friendlyError } from './friendlyError.js';
import { STATUS, useMyComplaints } from './useMyComplaints.js';

const MAX = 1000; // the API's limit

function Thread({ items }) {
  if (items.length === 0) {
    return <p className="masar-meta p-4 text-center">اكتب أي مشكلة أو سؤال، والعمليات هيردّوا عليك هنا.</p>;
  }
  return (
    <ol className="grid gap-3 p-4">
      {items.map((c) => (
        <li key={c.id} className="grid gap-1.5">
          <div className="max-w-[85%] justify-self-start rounded-card rounded-ss-sm bg-primary px-3 py-2 text-white">
            <p className="whitespace-pre-wrap">{c.message}</p>
            <p className="mt-1 text-xs text-white/75" dir="ltr">
              {c.orderId ? `${c.orderId} · ` : ''}{formatDate(c.createdAt)}
            </p>
          </div>
          {c.resolution ? (
            <div className="max-w-[85%] justify-self-end rounded-card rounded-se-sm border border-line bg-page px-3 py-2">
              <p className="text-xs font-bold text-primary">العمليات</p>
              <p className="whitespace-pre-wrap">{c.resolution}</p>
              <p className="masar-meta mt-1" dir="ltr">{formatDate(c.updatedAt)}</p>
            </div>
          ) : (
            <span className={`justify-self-start rounded-full px-2 py-0.5 text-xs ${STATUS[c.status]?.tone || ''}`}>
              {c.status === 'OPEN' ? 'اتبعتت، مستنية رد العمليات' : STATUS[c.status]?.text}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

export default function OpsChat({ open, onClose, orders }) {
  const { list, loading, error, send } = useMyComplaints(open ? 20000 : 0);
  const [text, setText] = useState('');
  const [orderId, setOrderId] = useState('');
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState('');
  const box = useRef(null);
  const input = useRef(null);

  const thread = list.filter((c) => c.againstRole === 'platform').reverse(); // oldest at the top, like a chat

  useEffect(() => {
    if (!open) return undefined;
    input.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => { // keep the newest message in view
    if (open && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [open, thread.length]);

  if (!open) return null;

  async function submit(e) {
    e.preventDefault();
    const message = text.trim();
    if (!message) return;
    setBusy(true);
    setSendError('');
    try {
      await send({ category: 'OTHER', message, againstRole: 'platform', orderId: orderId || undefined });
      setText('');
      setOrderId('');
    } catch (err) {
      setSendError(`الرسالة ماوصلتش: ${friendlyError(err.message)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-navy/40" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="ops-chat-title"
        className="flex h-full w-full max-w-md flex-col bg-card shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-3 border-b border-line p-4">
          <div>
            <h2 id="ops-chat-title">راسل العمليات</h2>
            <p className="masar-meta">الرد بيظهر هنا أول ما العمليات يردّوا.</p>
          </div>
          <button type="button" className="btn btn-masar-outline size-9 min-h-0 p-0" onClick={onClose} aria-label="اقفل">
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </header>

        <div ref={box} className="min-h-0 flex-1 overflow-y-auto" aria-live="polite">
          {loading ? <p className="masar-meta p-4">بنحمّل…</p> : <Thread items={thread} />}
          {error && <p className="mx-4 rounded-btn bg-danger-soft p-2 text-danger" role="alert">{friendlyError(error)}</p>}
        </div>

        <form className="grid gap-2 border-t border-line p-4" onSubmit={submit}>
          <label htmlFor="ops-order" className="sr-only">الطلب (اختياري)</label>
          <select id="ops-order" className="input" value={orderId} onChange={(e) => setOrderId(e.target.value)}>
            <option value="">من غير طلب معيّن</option>
            {orders.slice(0, 30).map((o) => (
              <option key={o.id} value={o.id}>{o.id} · {o.customerName}</option>
            ))}
          </select>
          <div className="flex items-end gap-2">
            <label htmlFor="ops-text" className="sr-only">رسالتك</label>
            <textarea
              id="ops-text"
              ref={input}
              className="input min-h-11 flex-1"
              rows={2}
              maxLength={MAX}
              placeholder="اكتب رسالتك…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) submit(e); }}
            />
            <button type="submit" className="btn btn-masar-primary min-h-11" disabled={busy || !text.trim()} aria-label="ابعت">
              <i className="bi bi-send" aria-hidden="true" />
            </button>
          </div>
          {sendError && <p className="text-xs text-danger" role="alert">{sendError}</p>}
        </form>
      </section>
    </div>
  );
}
