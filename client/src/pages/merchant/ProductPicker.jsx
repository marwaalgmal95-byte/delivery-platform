// OWNER: Member 1 — Merchant. Pick the order's products by quantity; the form adds up the amount.
// Products are added and edited in the store page (/merchant/products).
import { Link } from 'react-router-dom';
import { formatMoney } from '../../shared/format.js';
import { friendlyError } from './friendlyError.js';

function Stepper({ name, qty, max, onChange }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label={`كمية ${name}`}>
      <button type="button" className="btn btn-masar-outline size-8 min-h-0 p-0" onClick={() => onChange(qty - 1)} disabled={qty === 0} aria-label={`شيل ${name}`}>
        <i className="bi bi-dash" aria-hidden="true" />
      </button>
      <span className="w-6 text-center font-bold" aria-live="polite">{qty}</span>
      <button type="button" className="btn btn-masar-outline size-8 min-h-0 p-0" onClick={() => onChange(qty + 1)} disabled={qty >= max} aria-label={`زوّد ${name}`}>
        <i className="bi bi-plus" aria-hidden="true" />
      </button>
    </div>
  );
}

export default function ProductPicker({ catalog, qty, onQty }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="label mb-0" id="order-products-label">المنتجات</span>
        <Link to="/merchant/products" className="text-xs font-semibold text-primary hover:underline">عدّل المنتجات</Link>
      </div>
      <ul className="grid max-h-72 gap-1.5 overflow-y-auto rounded-btn border border-line p-2" aria-labelledby="order-products-label">
        {catalog.loading && <li className="masar-meta p-1">بنحمّل المنتجات…</li>}
        {catalog.error && <li className="p-1 text-xs text-danger" role="alert">{friendlyError(catalog.error)}</li>}
        {!catalog.loading && !catalog.error && catalog.items.length === 0 && <li className="masar-meta p-1">مفيش منتجات لسه. دوس «عدّل المنتجات» وضيف منتجاتك.</li>}
        {catalog.items.map((p) => {
          const n = qty[p.id] || 0;
          const out = p.stock === 0;
          return (
            <li key={p.id} className={`flex items-center justify-between gap-2 rounded-btn px-2 py-1 ${n > 0 ? 'bg-info-soft/50' : ''}`}>
              <div className="min-w-0">
                <p className={`truncate font-semibold ${out ? 'text-muted' : ''}`}>{p.name}</p>
                <p className="masar-meta">{formatMoney(p.price)}{p.stock !== null && (out ? ' · خلص' : ` · باقي ${p.stock}`)}</p>
              </div>
              <Stepper name={p.name} qty={n} max={p.stock ?? 1000} onChange={(v) => onQty(p.id, Math.max(0, v))} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
