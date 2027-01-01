// OWNER: Member 1 — Merchant. The merchant's store (/merchant/products): add, edit, hide, and count stock.
import { useState } from 'react';
import { formatMoney } from '../../shared/format.js';
import { friendlyError } from './friendlyError.js';
import { useCatalog } from './useCatalog.js';
import MerchantShell, { ThemeToggle } from './MerchantShell.jsx';

const EMPTY = { name: '', category: '', price: '', stock: '' };
const LOW = 5;
const toLatin = (s) => String(s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace('٫', '.').trim();

function read(form) {
  const name = form.name.trim(); const price = Number(toLatin(form.price)); const stock = toLatin(form.stock);
  if (!name) return { error: 'اكتب اسم المنتج.' };
  if (toLatin(form.price) === '' || !(price >= 0)) return { error: 'السعر لازم يكون رقم، صفر أو أكتر.' };
  if (stock !== '' && !/^\d{1,5}$/.test(stock)) return { error: 'الكمية لازم تكون رقم صحيح، أو سيبها فاضية.' };
  return { product: { name, price, category: form.category.trim(), stock: stock === '' ? null : Number(stock) } };
}

function Stock({ value }) {
  if (value === null) return <span className="text-muted">متاح دايماً</span>;
  const tone = value === 0 ? 'bg-danger-soft text-danger' : value <= LOW ? 'bg-warning-soft text-ink' : 'bg-success-soft text-success';
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${tone}`}>{value === 0 ? 'خلص' : `باقي ${value}`}</span>;
}

export default function ProductsPage() {
  const catalog = useCatalog();
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null); // product id
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null); // { ok, text }
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const shown = catalog.items.filter((p) => `${p.name} ${p.category}`.includes(search.trim()));
  const low = catalog.items.filter((p) => p.stock !== null && p.stock <= LOW).length;
  const cancel = () => { setEditing(null); setForm(EMPTY); };

  async function run(work, done) {
    setBusy(true); setNote(null);
    try { await work(); setNote({ ok: true, text: done }); return true; } catch (e) { setNote({ ok: false, text: friendlyError(e.message) }); return false; } finally { setBusy(false); }
  }
  async function submit(e) {
    e.preventDefault();
    const { product, error } = read(form);
    if (error) { setNote({ ok: false, text: error }); return; }
    if (await run(() => (editing ? catalog.update(editing, product) : catalog.add(product)), editing ? 'المنتج اتعدّل.' : 'المنتج اتضاف.')) cancel();
  }
  function edit(p) {
    setEditing(p.id); setNote(null);
    setForm({ name: p.name, category: p.category || '', price: String(p.price), stock: p.stock === null ? '' : String(p.stock) });
    document.getElementById('product-name')?.focus();
  }
  function remove(p) {
    if (window.confirm(`تشيل «${p.name}» من المنتجات؟`)) run(() => catalog.remove(p.id), 'المنتج اتشال.').then((ok) => { if (ok && editing === p.id) cancel(); });
  }

  return (
    <MerchantShell>
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><h1>المنتجات</h1><p className="masar-meta">{catalog.items.length} منتج{low > 0 ? ` · ${low} قرّب يخلص أو خلص` : ''}</p></div>
        <div className="flex flex-wrap gap-2">
          <input className="input max-w-64" type="search" placeholder="دوّر على منتج" aria-label="دوّر على منتج" value={search} onChange={(e) => setSearch(e.target.value)} />
          <ThemeToggle />
        </div>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <form className="card grid gap-3 p-4 xl:order-2" onSubmit={submit} noValidate>
          <h2>{editing ? 'تعديل منتج' : 'منتج جديد'}</h2>
          <div><label className="label" htmlFor="product-name">الاسم</label><input id="product-name" className="input" maxLength={60} value={form.name} onChange={set('name')} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="product-price">السعر</label><input id="product-price" className="input" inputMode="decimal" value={form.price} onChange={set('price')} /></div>
            <div><label className="label" htmlFor="product-stock">الكمية</label><input id="product-stock" className="input" inputMode="numeric" placeholder="من غير عدد" value={form.stock} onChange={set('stock')} /></div>
          </div>
          <div><label className="label" htmlFor="product-category">القسم (اختياري)</label><input id="product-category" className="input" maxLength={40} value={form.category} onChange={set('category')} /></div>
          <p className="masar-meta">سيب الكمية فاضية لو المنتج بيتعمل بالطلب. لو كتبتها، هتنقص لوحدها مع كل طلب.</p>
          {note && <p className={`rounded-btn p-2 ${note.ok ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'}`} role={note.ok ? 'status' : 'alert'}>{note.text}</p>}
          <div className="flex gap-2">
            <button type="submit" className="btn btn-masar-primary flex-1" disabled={busy}>{editing ? 'احفظ التعديل' : 'ضيف المنتج'}</button>
            {editing && <button type="button" className="btn btn-masar-outline" onClick={cancel}>إلغاء</button>}
          </div>
        </form>
        <section className="card min-w-0 p-4" aria-label="قايمة المنتجات">
          {catalog.loading && <p className="masar-meta">بنحمّل…</p>}
          {catalog.error && <p className="text-danger" role="alert">{friendlyError(catalog.error)} <button type="button" className="font-semibold underline" onClick={catalog.refresh}>جرّب تاني</button></p>}
          {!catalog.loading && !catalog.error && shown.length === 0 && <p className="p-4 text-center text-muted">{search ? 'مفيش منتج بالاسم ده.' : 'لسه مفيش منتجات. ضيف أول منتج.'}</p>}
          <ul className="grid gap-2">
            {shown.map((p) => (
              <li key={p.id} className={`flex flex-wrap items-center gap-3 rounded-btn border p-3 ${editing === p.id ? 'border-primary' : 'border-line'}`}>
                <div className="min-w-0 flex-1 basis-40"><p className="truncate font-bold">{p.name}</p><p className="masar-meta">{p.category || 'من غير قسم'}</p></div>
                <Stock value={p.stock} />
                <b className="whitespace-nowrap">{formatMoney(p.price)}</b>
                <div className="flex gap-1">
                  <button type="button" className="btn btn-masar-outline size-9 min-h-0 p-0" onClick={() => edit(p)} aria-label={`عدّل ${p.name}`}><i className="bi bi-pencil" aria-hidden="true" /></button>
                  <button type="button" className="btn btn-masar-outline size-9 min-h-0 p-0 text-danger" disabled={busy} onClick={() => remove(p)} aria-label={`شيل ${p.name}`}><i className="bi bi-trash3" aria-hidden="true" /></button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
    </MerchantShell>
  );
}
