// Team Leader. Operations inbox (/ops/messages): merchants' messages, and customer complaints with the decision of whose fault it was.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../shared/api.js';
import { formatDate } from '../../shared/format.js';
import { Messages, ReplyBox, SUPPORT_TYPE, SupportChip, useSupport } from '../../shared/support.jsx';

const FAULT = { merchant: 'التاجر أو المنتج', courier: 'المندوب', customer: 'العميل', platform: 'المنصة' };
const CATEGORY = { DELAY: 'تأخير', DAMAGED: 'طلب تالف', BEHAVIOUR: 'سلوك', PAYMENT: 'فلوس', WRONG_ITEM: 'صنف غلط', OTHER: 'حاجة تانية', PREP_DELAY: 'تأخير في التحضير', MISSING_ITEMS: 'طلب ناقص', BAD_TASTE: 'طعم وحش' };

function Inbox() {
  const support = useSupport(10000);
  const [id, setId] = useState(null);
  const thread = support.threads.find((t) => t.id === id);
  const open = (t) => { setId(t.id); if (t.unread) support.read(t.id); };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
      <section className={`card p-3 ${thread ? 'hidden lg:block' : ''}`}>
        {support.loading && <p className="masar-meta p-2">بنحمّل…</p>}
        {support.error && <p className="p-2 text-danger" role="alert">ماقدرناش نجيب الرسايل. هنجرّب تاني لوحدنا.</p>}
        {!support.loading && !support.error && support.threads.length === 0 && <p className="masar-meta p-2">مفيش رسايل من التجار.</p>}
        <ul className="grid gap-2">
          {support.threads.map((t) => (
            <li key={t.id}><button type="button" className={`w-full rounded-btn border p-3 text-start ${t.id === id ? 'border-primary' : t.unread ? 'border-warning' : 'border-line'}`} onClick={() => open(t)}>
              <span className="flex items-center justify-between gap-2"><b className="truncate">{t.merchantName}</b><SupportChip status={t.status} /></span>
              <span className="mt-1 block truncate">{SUPPORT_TYPE[t.type]}: {t.messages.at(-1)?.text}</span>
              <span className="masar-meta block" dir="ltr">{formatDate(t.updatedAt)}</span>
            </button></li>
          ))}
        </ul>
      </section>
      <section className={`card min-w-0 ${thread ? '' : 'hidden lg:block'}`}>
        {!thread ? <p className="masar-meta p-8 text-center">اختار رسالة علشان ترد عليها.</p> : <>
          <header className="flex flex-wrap items-center gap-3 border-b border-line p-4">
            <button type="button" className="btn btn-masar-outline size-9 min-h-0 p-0 lg:hidden" onClick={() => setId(null)} aria-label="ارجع للرسايل"><i className="bi bi-arrow-right" aria-hidden="true" /></button>
            <div className="min-w-0 flex-1"><h2>{thread.merchantName}</h2><p className="masar-meta">{SUPPORT_TYPE[thread.type]}{thread.orderId && <> · <span dir="ltr">{thread.orderId}</span></>}</p></div>
            <button type="button" className="btn btn-masar-outline min-h-9" onClick={() => support.setStatus(thread.id, thread.status === 'CLOSED' ? 'OPEN' : 'CLOSED').catch(support.refresh)}>{thread.status === 'CLOSED' ? 'افتحها تاني' : 'اقفل المحادثة'}</button>
          </header>
          <div className="max-h-[55vh] overflow-y-auto p-4"><Messages thread={thread} me="operations" /></div>
          <ReplyBox key={thread.id} id="inbox-reply" label="اكتب الرد…" onSend={(text) => support.reply(thread.id, text)} />
        </>}
      </section>
    </div>
  );
}

function Decision({ complaint, onDone }) {
  const [fault, setFault] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(status) {
    if (status === 'RESOLVED' && !fault) { setError('حدد المشكلة كانت من مين.'); return; }
    if (!note.trim()) { setError('اكتب اللي اتعمل في الشكوى.'); return; }
    setBusy(true); setError('');
    try { await api.resolveComplaint(complaint.id, status, note.trim(), fault || undefined); onDone(); } catch { setError('القرار ما اتحفظش. جرّب تاني.'); setBusy(false); }
  }
  return (
    <div className="mt-3 grid gap-2 border-t border-line pt-3">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="المشكلة من مين؟">
        {Object.entries(FAULT).map(([id, label]) => <label key={id} className={`cursor-pointer rounded-full border px-3 py-1 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary ${fault === id ? 'border-primary bg-primary text-white' : 'border-line'}`}><input type="radio" className="sr-only" name={`fault-${complaint.id}`} checked={fault === id} onChange={() => setFault(id)} />{label}</label>)}
      </div>
      {fault === 'merchant' && <p className="masar-meta">ده بيخصم من نقاط التاجر، وممكن يوقف حسابه.</p>}
      <input className="input" maxLength={1000} placeholder="اللي اتعمل في الشكوى" aria-label="اللي اتعمل في الشكوى" value={note} onChange={(e) => setNote(e.target.value)} />
      {error && <p className="text-xs text-danger" role="alert">{error}</p>}
      <div className="flex gap-2"><button type="button" className="btn btn-masar-primary min-h-9" disabled={busy} onClick={() => save('RESOLVED')}>اتحلّت</button><button type="button" className="btn btn-masar-outline min-h-9" disabled={busy} onClick={() => save('REJECTED')}>مش صحيحة</button></div>
    </div>
  );
}

function CustomerComplaints() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(false);
  const load = useCallback(async () => { try { setRows((await api.complaints()).filter((c) => c.fromRole === 'customer')); setError(false); } catch { setError(true); } }, []);
  useEffect(() => { load(); }, [load]);
  if (error) return <p className="card p-4 text-danger" role="alert">ماقدرناش نجيب الشكاوى. <button type="button" className="underline" onClick={load}>جرّب تاني</button></p>;
  if (!rows) return <p className="masar-meta">بنحمّل…</p>;
  if (!rows.length) return <p className="card masar-meta p-4">مفيش شكاوى من العملاء.</p>;
  return (
    <ul className="grid gap-3 lg:grid-cols-2">
      {rows.map((c) => {
        const waiting = c.status === 'OPEN' || c.status === 'IN_REVIEW';
        return (
          <li key={c.id} className="card p-4">
            <div className="flex items-center justify-between gap-2"><b>{CATEGORY[c.category] || c.category}</b><span className="masar-meta" dir="ltr">{c.orderId || '—'}</span></div>
            <p className="mt-1 whitespace-pre-wrap">{c.message}</p>
            <p className="masar-meta">{c.contactName || 'عميل'} · <span dir="ltr">{formatDate(c.createdAt)}</span></p>
            {waiting ? <Decision complaint={c} onDone={load} /> : <p className="mt-2 text-sm"><b>{c.status === 'RESOLVED' ? 'اتحلّت' : 'مش صحيحة'}{c.fault ? ` · من ${FAULT[c.fault]}` : ''}: </b>{c.resolution}</p>}
          </li>
        );
      })}
    </ul>
  );
}

const RETURN_FAULT = { merchant: 'المنتج أو التاجر', courier: 'المندوب', customer: 'العميل' };

function Returns() {
  const [rows, setRows] = useState(null);
  const [names, setNames] = useState({});
  const [error, setError] = useState(false);
  const load = useCallback(async () => {
    try {
      const [orders, merchants] = await Promise.all([api.listOrders({ status: 'RETURNED' }), api.listMerchants()]);
      setNames(Object.fromEntries(merchants.map((m) => [m.id, m.name]))); setRows(orders); setError(false);
    } catch { setError(true); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const decide = (id, fault) => api.setReturnFault(id, fault).then(load, () => setError(true));
  if (error) return <p className="card p-4 text-danger" role="alert">حصلت مشكلة. <button type="button" className="underline" onClick={load}>جرّب تاني</button></p>;
  if (!rows) return <p className="masar-meta">بنحمّل…</p>;
  if (!rows.length) return <p className="card masar-meta p-4">مفيش مرتجعات.</p>;
  return (
    <>
      <p className="masar-meta">المرتجع بسبب المندوب مش بيتحسب من طلبات باقة التاجر.</p>
      <ul className="grid gap-3 lg:grid-cols-2">
        {rows.map((o) => (
          <li key={o.id} className="card p-4">
            <div className="flex items-center justify-between gap-2"><b>{names[o.merchantId] || o.merchantId}</b><span className="masar-meta" dir="ltr">{o.id}</span></div>
            <p className="mt-1">{o.returnReason || 'من غير سبب مكتوب'}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3" role="group" aria-label="سبب المرتجع">
              <span className="masar-meta">السبب من:</span>
              {Object.entries(RETURN_FAULT).map(([id, label]) => <button key={id} type="button" aria-pressed={o.returnFault === id} className={`rounded-full border px-3 py-1 text-sm ${o.returnFault === id ? 'border-primary bg-primary text-white' : 'border-line hover:border-primary'}`} onClick={() => decide(o.id, id)}>{label}</button>)}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

const LEVEL = { GOOD: ['سليم', 'text-success'], WARNING: ['تحذير', 'text-warning'], SUSPENDED: ['موقوف', 'text-danger'], PROBATION: ['تحت الملاحظة', 'text-warning'], BANNED: ['مقفول', 'text-danger'] };

function Reinstate({ merchant, onDone }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    if (!note.trim()) { setError('اكتب سبب الفك.'); return; }
    setBusy(true); setError('');
    try { await api.reinstateMerchant(merchant.id, note.trim()); onDone(); } catch { setError('ما اتحفظش. جرّب تاني.'); setBusy(false); }
  }
  return (
    <form className="mt-3 grid gap-2 border-t border-line pt-3" onSubmit={submit}>
      <div className="flex gap-2"><input className="input" maxLength={300} placeholder="سبب الفك" aria-label={`سبب فك ${merchant.name}`} value={note} onChange={(e) => setNote(e.target.value)} /><button type="submit" className="btn btn-masar-primary whitespace-nowrap" disabled={busy}>رجّع الحساب</button></div>
      {error && <p className="text-xs text-danger" role="alert">{error}</p>}
    </form>
  );
}

function Standings() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(false);
  const load = useCallback(async () => { try { setRows(await api.merchantStandings()); setError(false); } catch { setError(true); } }, []);
  useEffect(() => { load(); }, [load]);
  if (error) return <p className="card p-4 text-danger" role="alert">حصلت مشكلة. <button type="button" className="underline" onClick={load}>جرّب تاني</button></p>;
  if (!rows) return <p className="masar-meta">بنحمّل…</p>;
  if (!rows.length) return <p className="card masar-meta p-4">كل التجار معاهم 100 نقطة.</p>;
  return (
    <ul className="grid gap-3 lg:grid-cols-2">
      {rows.map((m) => (
        <li key={m.id} className="card p-4">
          <div className="flex items-center justify-between gap-2"><b>{m.name}</b><span><b className="text-lg">{m.standing.points}</b> من {m.standing.max}</span></div>
          <p className={LEVEL[m.standing.level][1]}>{LEVEL[m.standing.level][0]}{m.standing.suspendedUntil && <> لحد <span dir="ltr">{formatDate(m.standing.suspendedUntil)}</span></>}</p>
          {['SUSPENDED', 'PROBATION', 'BANNED'].includes(m.standing.level) && <Reinstate merchant={m} onDone={load} />}
        </li>
      ))}
    </ul>
  );
}

export default function SupportInbox() {
  const [tab, setTab] = useState('messages');
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <h1>الرسايل والشكاوى</h1>
      <nav className="flex max-w-full gap-1 justify-self-start overflow-x-auto rounded-btn bg-card p-1">
        {[['messages', 'رسايل التجار'], ['complaints', 'شكاوى العملاء'], ['returns', 'المرتجعات'], ['points', 'نقاط التجار']].map(([id, label]) => <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} className={`btn min-h-9 ${tab === id ? 'btn-masar-primary' : 'text-muted hover:text-ink'}`} onClick={() => setTab(id)}>{label}</button>)}
      </nav>
      {tab === 'messages' ? <Inbox /> : tab === 'returns' ? <Returns /> : tab === 'points' ? <Standings /> : <CustomerComplaints />}
    </div>
  );
}
