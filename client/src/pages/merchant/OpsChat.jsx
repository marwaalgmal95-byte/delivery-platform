// OWNER: Member 1 — Merchant. "راسل العمليات": conversations with operations (shared/support.jsx, /support in the API).
// The list first; opening one shows its messages, and "رسالة جديدة" starts a question, a request or a complaint.
import { useEffect, useRef, useState } from 'react';
import { formatDate } from '../../shared/format.js';
import { Messages, ReplyBox, SUPPORT_TYPE, SupportChip } from '../../shared/support.jsx';
import { friendlyError } from './friendlyError.js';

export default function OpsChat({ open, onClose, orders, support }) {
  const [view, setView] = useState(null); // null = list, 'new', or a conversation id
  const [type, setType] = useState('QUESTION');
  const [orderId, setOrderId] = useState('');
  const box = useRef(null);
  const thread = support.threads.find((t) => t.id === view);
  const { read } = support;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [view, thread?.messages.length]);
  useEffect(() => { if (open && thread?.unread) read(thread.id); }, [open, thread?.id, thread?.unread]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-navy/40" onClick={onClose}>
      <section role="dialog" aria-modal="true" aria-labelledby="ops-chat-title" className="flex h-full w-full max-w-md flex-col bg-card shadow-xl" onClick={(e) => e.stopPropagation()}>
        <header className="flex items-center gap-3 border-b border-line p-4">
          {view && <button type="button" className="btn btn-masar-outline size-9 min-h-0 p-0" onClick={() => setView(null)} aria-label="ارجع للرسايل"><i className="bi bi-arrow-right" aria-hidden="true" /></button>}
          <div className="min-w-0 flex-1">
            <h2 id="ops-chat-title">{view === 'new' ? 'رسالة جديدة' : thread ? SUPPORT_TYPE[thread.type] : 'راسل العمليات'}</h2>
            {thread ? <div className="mt-1 flex items-center gap-2"><SupportChip status={thread.status} />{thread.orderId && <span className="masar-meta" dir="ltr">{thread.orderId}</span>}</div> : <p className="masar-meta">استفسار أو طلب أو شكوى، والرد بيظهر هنا.</p>}
          </div>
          <button type="button" className="btn btn-masar-outline size-9 min-h-0 p-0" onClick={onClose} aria-label="اقفل"><i className="bi bi-x-lg" aria-hidden="true" /></button>
        </header>

        {support.error && <p className="m-4 mb-0 rounded-btn bg-danger-soft p-2 text-danger" role="alert">{friendlyError(support.error)}</p>}

        {!view && (
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <button type="button" className="btn btn-masar-primary mb-4 w-full" onClick={() => setView('new')}><i className="bi bi-plus-lg" aria-hidden="true" />رسالة جديدة</button>
            {support.loading && <p className="masar-meta">بنحمّل…</p>}
            {!support.loading && support.threads.length === 0 && <p className="masar-meta text-center">لسه مابعتش رسايل.</p>}
            <ul className="grid gap-2">
              {support.threads.map((t) => (
                <li key={t.id}>
                  <button type="button" className={`w-full rounded-btn border p-3 text-start ${t.unread ? 'border-primary bg-info-soft/50' : 'border-line'}`} onClick={() => setView(t.id)}>
                    <span className="flex items-center justify-between gap-2"><b>{SUPPORT_TYPE[t.type]}{t.unread && <span className="ms-2 text-xs text-primary">رد جديد</span>}</b><SupportChip status={t.status} /></span>
                    <span className="mt-1 block truncate">{t.messages.at(-1)?.text}</span>
                    <span className="masar-meta block" dir="ltr">{formatDate(t.updatedAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {view === 'new' && (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <fieldset>
                <legend className="label">نوع الرسالة</legend>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(SUPPORT_TYPE).map(([id, label]) => (
                    <label key={id} className={`cursor-pointer rounded-full border px-4 py-1.5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary ${type === id ? 'border-primary bg-primary text-white' : 'border-line hover:border-primary'}`}>
                      <input type="radio" name="support-type" className="sr-only" checked={type === id} onChange={() => setType(id)} />{label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label htmlFor="ops-order" className="label mt-4">تخص طلب معيّن؟ (اختياري)</label>
              <select id="ops-order" className="input" value={orderId} onChange={(e) => setOrderId(e.target.value)}>
                <option value="">لأ</option>
                {orders.slice(0, 30).map((o) => <option key={o.id} value={o.id}>{o.id} · {o.customerName}</option>)}
              </select>
            </div>
            <ReplyBox id="ops-text" label="اكتب رسالتك…" onSend={async (message) => { const t = await support.start({ type, message, orderId: orderId || undefined }); setOrderId(''); setView(t.id); }} />
          </>
        )}

        {thread && (
          <>
            <div ref={box} className="min-h-0 flex-1 overflow-y-auto p-4" aria-live="polite"><Messages thread={thread} me="merchant" /></div>
            <ReplyBox key={thread.id} id="ops-reply" label="اكتب ردك…" onSend={(text) => support.reply(thread.id, text)} />
          </>
        )}
      </section>
    </div>
  );
}
