// OWNER: Member 1 — Merchant. One order, at /merchant?order=<id> (opened from the order number in
// «آخر الطلبات» or in «تقييمي»). GET /orders/:id answers 404 when the order doesn't exist or belongs
// to another merchant: then the «الطلب مش موجود» page shows, with a box to try another number.
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../shared/api.js';
import { formatDate, formatMoney } from '../../shared/format.js';
import StatusBadge from '../../shared/StatusBadge.jsx';
import { statusLabel } from '../../shared/statusColors.js';
import { friendlyError } from './friendlyError.js';
import { awaitingCourier } from './orderTiming.js';
import ShareButtons from './ShareButtons.jsx';
import StatusCell from './StatusCell.jsx';
import { useClock } from './useClock.js';
import { useOrderCouriers } from './useOrderCouriers.js';
import PaymentChip from './PaymentChip.jsx';
import { isCard } from './payment.js';

const WITH_COURIER = new Set(['ASSIGNED', 'IN_DELIVERY', 'DELAYED']);
// The server writes some notes itself, in English; the step already says the same thing.
const AUTO_NOTE = /^(Order created|Assigned to|Auto-dispatch|Offered to)/i;
const BY = { merchant: 'انت', courier: 'المندوب', admin: 'العمليات', system: 'السيستم', customer: 'العميل' };

function Back() {
  return (
    <Link to="/merchant" className="justify-self-start text-sm text-primary hover:underline">
      <i className="bi bi-arrow-right me-1" aria-hidden="true" />رجوع للطلبات
    </Link>
  );
}

// Look up another order by its number from the not-found page.
function FindOrder({ initial = '' }) {
  const navigate = useNavigate();
  const [id, setId] = useState(initial);
  const submit = (e) => {
    e.preventDefault();
    const v = id.trim();
    if (v) navigate(`/merchant?order=${encodeURIComponent(v)}`);
  };
  return (
    <form className="flex w-full max-w-sm gap-2" onSubmit={submit} role="search">
      <label htmlFor="find-order" className="sr-only">رقم الطلب</label>
      <input id="find-order" className="input flex-1" dir="ltr" placeholder="ord-1001" value={id} onChange={(e) => setId(e.target.value)} autoComplete="off" />
      <button type="submit" className="btn btn-masar-primary" disabled={!id.trim()}>
        <i className="bi bi-search" aria-hidden="true" />دوّر
      </button>
    </form>
  );
}

export function OrderNotFound({ orderId, onChat }) {
  return (
    <div className="grid gap-4">
      <Back />
      <section className="card grid justify-items-center gap-4 px-5 py-10 text-center" aria-labelledby="nf-title">
        <span className="grid size-20 place-items-center rounded-full bg-warning-soft" aria-hidden="true">
          <i className="bi bi-search text-4xl text-warning" />
        </span>
        <div className="grid gap-2">
          <h1 id="nf-title" className="text-2xl">الطلب مش موجود</h1>
          <p className="text-muted">
            مالقيناش طلب برقم <b className="text-ink" dir="ltr">{orderId}</b> في طلبات محلك.
          </p>
        </div>
        <ul className="grid max-w-md gap-1.5 text-start text-sm">
          <li className="flex gap-2"><i className="bi bi-dot text-xl leading-none text-muted" aria-hidden="true" />اتأكد إن الرقم مكتوب صح، زي <span dir="ltr" className="font-semibold">ord-1001</span>.</li>
          <li className="flex gap-2"><i className="bi bi-dot text-xl leading-none text-muted" aria-hidden="true" />ممكن يكون طلب محل تاني، وكل محل بيشوف طلباته هو بس.</li>
          <li className="flex gap-2"><i className="bi bi-dot text-xl leading-none text-muted" aria-hidden="true" />لو العميل بعتلك لينك تتبع، اللينك ده للعميل بس ومش رقم الطلب.</li>
        </ul>
        <FindOrder />
        <div className="flex flex-wrap justify-center gap-2">
          <Link to="/merchant" className="btn btn-masar-outline"><i className="bi bi-list-ul" aria-hidden="true" />كل الطلبات</Link>
          {onChat && <button type="button" className="btn btn-masar-outline" onClick={onChat}><i className="bi bi-chat-dots" aria-hidden="true" />راسل العمليات</button>}
        </div>
      </section>
    </div>
  );
}

function Field({ label, children, wide }) {
  return (
    <div className={wide ? 'sm:col-span-2' : ''}>
      <dt className="text-muted">{label}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  );
}

export default function OrderDetails({ orderId, merchantName, sla, onChat }) {
  const [order, setOrder] = useState(null);
  const [state, setState] = useState('loading'); // loading | ok | missing | error
  const [error, setError] = useState(null);
  const now = useClock(30000);
  const [courier] = useOrderCouriers(order ? [order] : []);

  const load = useCallback(async () => {
    try {
      const o = await api.getOrder(orderId);
      setOrder(o); setState('ok');
    } catch (e) {
      if (e.status === 404) { setState('missing'); return; }
      setError(e.message); setState('error');
    }
  }, [orderId]);
  useEffect(() => { load(); }, [load]);

  if (state === 'missing') return <OrderNotFound orderId={orderId} onChat={onChat} />;
  if (state === 'error') {
    return (
      <div className="grid gap-4">
        <Back />
        <div className="card flex flex-wrap items-center justify-between gap-3 border-danger bg-danger-soft p-4 text-danger" role="alert">
          <span>الطلب ماتحمّلش: {friendlyError(error)}</span>
          <button type="button" className="btn btn-masar-outline min-h-9 bg-card" onClick={load}>جرّب تاني</button>
        </div>
      </div>
    );
  }
  if (state === 'loading') return <div className="grid gap-4"><Back /><div className="card h-80 animate-pulse bg-line/40" aria-busy="true" aria-label="بنحمّل الطلب" /></div>;

  const fee = order.fees?.deliveryFee ?? order.deliveryFee;
  const history = [...(order.history || [])].reverse(); // newest first

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Back />
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="flex flex-wrap items-center gap-3"><span dir="ltr">{order.id}</span><StatusBadge status={order.status} /></h1>
          <p className="masar-meta">اتعمل <span dir="ltr">{formatDate(order.createdAt)}</span></p>
        </div>
        <ShareButtons order={order} merchantName={merchantName} sla={sla} withWhatsApp={WITH_COURIER.has(order.status) && !awaitingCourier(order)} />
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid gap-4">
          <section className="card grid gap-3 p-5" aria-labelledby="od-customer">
            <h2 id="od-customer" className="text-lg">العميل</h2>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <Field label="الاسم">{order.customerName}</Field>
              <Field label="التليفون"><span dir="ltr">{order.customerPhone}</span>{order.customerPhoneAlt && <> · <span dir="ltr">{order.customerPhoneAlt}</span></>}</Field>
              <Field label="العنوان" wide>{order.address}</Field>
              {order.notes && <Field label="ملاحظات للمندوب" wide>{order.notes}</Field>}
            </dl>
          </section>

          <section className="card grid gap-3 p-5" aria-labelledby="od-money">
            <h2 id="od-money" className="text-lg">الحساب</h2>
            {order.items?.length > 0 && (
              <ul className="grid gap-1 text-sm">
                {order.items.map((it, i) => (
                  <li key={it.productId || i} className="flex justify-between gap-2">
                    <span>{it.name || it.productId} × {it.qty}</span>
                    {it.price != null && <span dir="ltr">{formatMoney(it.price * it.qty)}</span>}
                  </li>
                ))}
              </ul>
            )}
            <dl className="grid gap-1.5 text-sm">
              <div className="flex justify-between gap-2"><dt className="text-muted">قيمة الطلب</dt><dd dir="ltr">{formatMoney(order.amount)}</dd></div>
              {fee != null && <div className="flex justify-between gap-2"><dt className="text-muted">التوصيل</dt><dd dir="ltr">{formatMoney(fee)}</dd></div>}
              {order.fees?.merchantCommission != null && <div className="flex justify-between gap-2"><dt className="text-muted">عمولة المنصة (<span dir="ltr">{order.fees.commissionPct}%</span>)</dt><dd dir="ltr">{formatMoney(order.fees.merchantCommission)}</dd></div>}
              <div className="flex justify-between gap-2 border-t border-line pt-2 font-bold"><dt>على العميل</dt><dd dir="ltr">{formatMoney((order.amount || 0) + (fee || 0))}</dd></div>
              <div className="flex items-center justify-between gap-2"><dt className="text-muted">طريقة الدفع</dt><dd><PaymentChip order={order} /></dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">{isCard(order) ? 'المندوب بيحصّل (اتدفع للمنصة)' : 'المندوب بيحصّل ويحوّل للمنصة'}</dt><dd dir="ltr" className="font-semibold">{isCard(order) ? formatMoney(0) : formatMoney(order.collectOnDelivery ?? (order.amount || 0) + (fee || 0))}</dd></div>
            </dl>
          </section>
        </div>

        <div className="grid gap-4">
          <section className="card grid gap-3 p-5" aria-labelledby="od-now">
            <h2 id="od-now" className="text-lg">دلوقتي</h2>
            <StatusCell order={order} now={now} sla={sla} />
            {order.courierId && (
              <p className="flex items-center gap-2 text-sm">
                <i className="bi bi-person-badge text-muted" aria-hidden="true" />
                المندوب: <b>{courier?.loading ? 'بنجيب الاسم…' : courier?.name}</b>
              </p>
            )}
          </section>

          <section className="card grid gap-3 p-5" aria-labelledby="od-history">
            <h2 id="od-history" className="text-lg">مراحل الطلب</h2>
            <ol className="grid gap-0">
              {history.map((h, i) => (
                <li key={`${h.status}-${h.at}`} className="relative flex gap-3 pb-4 last:pb-0">
                  {i < history.length - 1 && <span className="absolute start-[7px] top-4 h-full w-0.5 bg-line" aria-hidden="true" />}
                  <span className={`relative mt-1 size-4 flex-none rounded-full border-2 border-card ${i === 0 ? 'bg-primary' : 'bg-line'}`} aria-hidden="true" />
                  <div className="grid">
                    <span className="font-semibold">{statusLabel(h.status)}</span>
                    <span className="masar-meta"><span dir="ltr">{formatDate(h.at)}</span>{h.by && ` · ${BY[h.by] || h.by}`}</span>
                    {h.note && !AUTO_NOTE.test(h.note) && <span className="text-sm text-muted">{h.note}</span>}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
