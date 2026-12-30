// OWNER: Member 1 — Merchant. Pick the order's products by quantity; the form adds up the amount.
// "عدّل القايمة" adds or deletes products (saved in this browser, see useCatalog.js).
import { useState } from 'react';
import { formatMoney } from '../../shared/format.js';

const toLatin = (s) => s.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));

function Stepper({ name, qty, onChange }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label={`كمية ${name}`}>
      <button type="button" className="btn btn-masar-outline size-8 min-h-0 p-0" onClick={() => onChange(qty - 1)} disabled={qty === 0} aria-label={`شيل ${name}`}>
        <i className="bi bi-dash" aria-hidden="true" />
      </button>
      <span className="w-6 text-center font-bold" aria-live="polite">{qty}</span>
      <button type="button" className="btn btn-masar-outline size-8 min-h-0 p-0" onClick={() => onChange(qty + 1)} aria-label={`زوّد ${name}`}>
        <i className="bi bi-plus" aria-hidden="true" />
      </button>
    </div>
  );
}

export default function ProductPicker({ catalog, qty, onQty }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [error, setError] = useState('');

  function add() {
    const n = name.trim();
    const p = Number(toLatin(price));
    if (!n) return setError('اكتب اسم المنتج.');
    if (price.trim() === '' || Number.isNaN(p) || p < 0) return setError('السعر لازم يكون رقم صفر أو أكتر.');
    catalog.add(n, p);
    setName('');
    setPrice('');
    setError('');
  }

  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="label mb-0" id="order-products-label">المنتجات</span>
        <button type="button" className="text-xs font-semibold text-primary hover:underline" onClick={() => setEditing((e) => !e)} aria-expanded={editing}>
          {editing ? 'خلّصت' : 'عدّل القايمة'}
        </button>
      </div>

      <ul className="grid gap-1.5 rounded-btn border border-line p-2" aria-labelledby="order-products-label">
        {catalog.items.length === 0 && <li className="masar-meta p-1">مفيش منتجات. دوس «عدّل القايمة» وضيف منتجاتك.</li>}
        {catalog.items.map((p) => {
          const n = qty[p.id] || 0;
          return (
            <li key={p.id} className={`flex items-center justify-between gap-2 rounded-btn px-2 py-1 ${n > 0 ? 'bg-info-soft/50' : ''}`}>
              <div className="min-w-0">
                <p className="truncate font-semibold">{p.name}</p>
                <p className="masar-meta">{formatMoney(p.price)}</p>
              </div>
              {editing ? (
                <button type="button" className="btn btn-masar-outline min-h-8 px-2 text-danger" onClick={() => { onQty(p.id, 0); catalog.remove(p.id); }} aria-label={`امسح ${p.name}`}>
                  <i className="bi bi-trash3" aria-hidden="true" />
                </button>
              ) : (
                <Stepper name={p.name} qty={n} onChange={(v) => onQty(p.id, Math.max(0, v))} />
              )}
            </li>
          );
        })}
      </ul>

      {editing && (
        <div className="mt-2 grid gap-1">
          <div className="grid grid-cols-[minmax(0,1fr)_6rem_auto] gap-2">
            <input className="input" placeholder="اسم المنتج" aria-label="اسم المنتج الجديد" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            <input className="input" placeholder="السعر" aria-label="سعر المنتج الجديد" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
            <button type="button" className="btn btn-masar-primary min-h-0 px-3" onClick={add}>ضيف</button>
          </div>
          {error && <p className="text-xs text-danger" role="alert">{error}</p>}
          <p className="masar-meta">القايمة محفوظة على الجهاز ده بس.</p>
        </div>
      )}
    </div>
  );
}
