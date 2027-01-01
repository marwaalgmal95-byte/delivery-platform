// OWNER: Member 1 — Merchant. "آخر الطلبات" table, newest first.
// - New orders (CREATED): a checkbox for bulk dispatch, and "وزّع تلقائي" for one.
// - Orders with a courier: copy the tracking link, or send it on WhatsApp with the stage times.
// - The order number opens its details (?order=<id>).
// - Every row: how long the order has been in its stage; late / returned / cancelled show the reason.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../shared/api.js';
import { formatDate, formatMoney } from '../../shared/format.js';
import ShareButtons from './ShareButtons.jsx';
import StatusCell from './StatusCell.jsx';
import { useClock } from './useClock.js';
import { awaitingCourier } from './orderTiming.js';
import { friendlyError } from './friendlyError.js';
import PaymentChip from './PaymentChip.jsx';

const WITH_COURIER = new Set(['ASSIGNED', 'IN_DELIVERY', 'DELAYED']);
const ESCALATED = 'مفيش مندوب قريب دلوقتي، والعمليات بتتابع.';

function DispatchButton({ order, onDone, disabled }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);

  async function dispatch() {
    setBusy(true);
    setNote(null);
    try {
      await api.dispatchOrder(order.id);
    } catch (err) {
      setNote(err.code === 'DISPATCH_ESCALATED' ? ESCALATED : `التوزيع ماتمّش: ${friendlyError(err.message)}`);
    } finally {
      setBusy(false);
      onDone(); // the row turns ASSIGNED without a reload when it worked
    }
  }
  return (
    <div className="grid justify-items-end gap-1">
      <button type="button" className="btn btn-masar-outline min-h-9 px-2.5 whitespace-nowrap" onClick={dispatch} disabled={busy || disabled}>
        <i className="bi bi-send" aria-hidden="true" />
        {busy ? 'بنوزّع…' : 'وزّع تلقائي'}
      </button>
      {note && <p className="max-w-48 text-end text-xs text-warning" role="status">{note}</p>}
    </div>
  );
}

export default function OrdersTable({ orders, loading, error, onChange, merchantName, sla }) {
  const now = useClock();
  const [picked, setPicked] = useState(() => new Set());
  const [bulk, setBulk] = useState(null); // { running, done, total } while dispatching, then { summary }

  const rows = [...orders].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const fresh = rows.filter((o) => o.status === 'CREATED').map((o) => o.id);
  // Only orders that are still new can stay picked (one may have been taken by hand meanwhile).
  const selected = fresh.filter((id) => picked.has(id));
  const allPicked = fresh.length > 0 && selected.length === fresh.length;
  const running = !!bulk?.running;

  const toggle = (id) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleAll = () => setPicked(allPicked ? new Set() : new Set(fresh));

  // One by one, so two orders never race for the same nearest courier.
  async function dispatchSelected() {
    const ids = selected;
    let ok = 0;
    let waiting = 0;
    let failed = 0;
    for (let i = 0; i < ids.length; i++) {
      setBulk({ running: true, done: i, total: ids.length });
      try {
        await api.dispatchOrder(ids[i]);
        ok++;
      } catch (err) {
        if (err.code === 'DISPATCH_ESCALATED') waiting++;
        else failed++;
      }
    }
    const parts = [`اتبعت لمندوب ${ok} من ${ids.length}`];
    if (waiting) parts.push(`${waiting} مستنيين مندوب والعمليات بتتابع`);
    if (failed) parts.push(`${failed} ماتوزّعوش`);
    setBulk({ summary: `${parts.join('، ')}.`, tone: ok === ids.length ? 'success' : 'warning' });
    setPicked(new Set());
    onChange();
  }

  return (
    <section className="card min-w-0 p-4" aria-labelledby="orders-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="orders-title">آخر الطلبات</h2>
        {selected.length > 0 && (
          <button type="button" className="btn btn-masar-primary min-h-9" onClick={dispatchSelected} disabled={running}>
            <i className="bi bi-send" aria-hidden="true" />
            {running ? `بنوزّع ${bulk.done + 1} من ${bulk.total}…` : `وزّع المحدد (${selected.length})`}
          </button>
        )}
      </div>
      {bulk?.summary && (
        <p className={`mt-3 rounded-btn p-2.5 ${bulk.tone === 'success' ? 'bg-success-soft text-success' : 'bg-warning-soft text-ink'}`} role="status">
          {bulk.summary}
          <button type="button" className="ms-2 text-xs font-semibold underline" onClick={() => setBulk(null)}>تمام</button>
        </p>
      )}

      {loading && <p className="mt-3 text-muted">بنحمّل الطلبات…</p>}
      {error && rows.length === 0 && <p className="mt-3 text-muted">ماقدرناش نجيب الطلبات.</p>}
      {!loading && !error && rows.length === 0 && <p className="mt-3 text-muted">لسه مفيش طلبات. اعمل أول طلب من الفورم.</p>}

      {/* Phones: one card per order, so status and buttons are visible without scrolling sideways */}
      {rows.length > 0 && (
        <div className="mt-3 md:hidden">
          {fresh.length > 0 && (
            <label className="mb-2 inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-5 accent-primary"
                checked={allPicked}
                onChange={toggleAll}
                disabled={running}
              />
              حدد كل الطلبات الجديدة ({fresh.length})
            </label>
          )}
          <ul className="grid gap-2.5">
            {rows.map((o) => {
              const isNew = o.status === 'CREATED';
              return (
                <li key={o.id} className={`relative rounded-btn border border-line p-3 ${picked.has(o.id) && isNew ? 'bg-info-soft/50' : ''}`}>
                  <div className="flex items-start gap-2.5">
                    {isNew && (
                      <input
                        type="checkbox"
                        className="mt-1 size-5 flex-none accent-primary"
                        checked={picked.has(o.id)}
                        onChange={() => toggle(o.id)}
                        disabled={running}
                        aria-label={`حدد الطلب ${o.id}`}
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{o.customerName}</p>
                          <p className="masar-meta truncate">{o.address}</p>
                        </div>
                        <div className="grid justify-items-end gap-1">
                          <p className="font-bold whitespace-nowrap">{formatMoney(o.amount)}</p>
                          <PaymentChip order={o} />
                        </div>
                      </div>
                      <p className="masar-meta mt-1" dir="ltr"><Link to={`/merchant?order=${encodeURIComponent(o.id)}`} className="font-semibold text-primary hover:underline">{o.id}</Link> · {formatDate(o.createdAt)}</p>
                      <div className="mt-2 flex flex-wrap items-end justify-between gap-2">
                        <StatusCell order={o} now={now} sla={sla} />
                        {isNew
                          ? <DispatchButton order={o} onDone={onChange} disabled={running} />
                          : <ShareButtons order={o} merchantName={merchantName} sla={sla} withWhatsApp={WITH_COURIER.has(o.status) && !awaitingCourier(o)} />}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Tablets and up: the table from the design.
          relative: keeps the hidden screen-reader labels inside the scroll box, or they widen the page */}
      {rows.length > 0 && (
        <div className="relative mt-3 hidden overflow-x-auto md:block">
          <table className="table min-w-[640px]">
            <thead>
              <tr>
                <th scope="col" className="w-8">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={allPicked}
                    ref={(el) => { if (el) el.indeterminate = selected.length > 0 && !allPicked; }}
                    onChange={toggleAll}
                    disabled={fresh.length === 0 || running}
                    aria-label="حدد كل الطلبات الجديدة"
                  />
                </th>
                <th scope="col">الطلب</th>
                <th scope="col">العميل والعنوان</th>
                <th scope="col">المبلغ</th>
                <th scope="col">الحالة والوقت</th>
                <th scope="col"><span className="sr-only">إجراء</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => {
                const isNew = o.status === 'CREATED';
                return (
                  <tr key={o.id} className={picked.has(o.id) && isNew ? 'bg-info-soft/50' : ''}>
                    <td>
                      {isNew && (
                        <input
                          type="checkbox"
                          className="size-4 accent-primary"
                          checked={picked.has(o.id)}
                          onChange={() => toggle(o.id)}
                          disabled={running}
                          aria-label={`حدد الطلب ${o.id}`}
                        />
                      )}
                    </td>
                    <td>
                      <Link to={`/merchant?order=${encodeURIComponent(o.id)}`} className="block font-bold whitespace-nowrap text-primary hover:underline" dir="ltr" title="تفاصيل الطلب">{o.id}</Link>
                      <span className="masar-meta whitespace-nowrap" dir="ltr">{formatDate(o.createdAt)}</span>
                    </td>
                    <td className="max-w-40">
                      <span className="block truncate">{o.customerName}</span>
                      <span className="masar-meta block truncate" title={o.address}>{o.address}</span>
                    </td>
                    <td className="whitespace-nowrap">
                      <span className="block">{formatMoney(o.amount)}</span>
                      <PaymentChip order={o} />
                    </td>
                    <td><StatusCell order={o} now={now} sla={sla} /></td>
                    <td className="text-end">
                      {isNew
                        ? <DispatchButton order={o} onDone={onChange} disabled={running} />
                        : <ShareButtons order={o} merchantName={merchantName} sla={sla} withWhatsApp={WITH_COURIER.has(o.status) && !awaitingCourier(o)} />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
