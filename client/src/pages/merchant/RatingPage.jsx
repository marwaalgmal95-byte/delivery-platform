// OWNER: Member 1 — Merchant. «تقييمي» view of the dashboard (?view=rating).
// GET /merchants/me/feedback → { rating, delivered, against, items }. Operations review each customer
// complaint and set whose fault it was; only the product's fault (fault === 'merchant') lowers the rating:
// rating = 5 × (1 − against ÷ delivered), null while nothing was delivered.
// `standing` = the merchant's points (out of 100), their rules and every change (PointsCard.jsx, points.js).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../shared/api.js';
import { formatDate } from '../../shared/format.js';
import { friendlyError } from './friendlyError.js';
import { CATEGORY } from './useMyComplaints.js';
import PointsCard from './PointsCard.jsx';

// How each change to the points reads in the list
function changeText(h) {
  if (h.kind === 'reset') return 'العمليات راجعت حسابك';
  if (h.kind === 'rating') return `تقييم ${h.stars} نجوم من عميل`;
  return `شكوى: ${CATEGORY[h.category] || h.category}`;
}
const OUTCOME = { SUSPENDED: 'الحساب اتوقف 3 أيام', BANNED: 'الحساب اتقفل نهائي', PROBATION_OVER: 'خلصت فترة الملاحظة', REINSTATED: 'الحساب رجع يشتغل' };

// The rules, then every change to the points, newest first
function PointsSection({ standing: s }) {
  const [all, setAll] = useState(false);
  const history = all ? s.history : s.history.slice(0, 6);
  const rules = [
    ['PREP_DELAY', s.rules.byCategory.PREP_DELAY], ['WRONG_ITEM', s.rules.byCategory.WRONG_ITEM],
    ['MISSING_ITEMS', s.rules.byCategory.MISSING_ITEMS], ['BAD_TASTE', s.rules.byCategory.BAD_TASTE],
  ];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section className="card grid gap-3 p-5" aria-labelledby="points-history">
        <h2 id="points-history" className="text-lg">اللي غيّر نقاطك</h2>
        {s.history.length === 0 ? (
          <p className="rounded-btn bg-page p-4 text-center text-muted">نقاطك ماتغيّرتش. مفيش شكاوى اتقررت عليك ولا تقييمات 4 أو 5 نجوم لحد دلوقتي.</p>
        ) : (
          <ul className="grid gap-2">
            {history.map((h, i) => (
              <li key={`${h.at}-${i}`} className="flex flex-wrap items-center justify-between gap-2 rounded-btn border border-line p-3">
                <div className="grid gap-0.5">
                  <b>{changeText(h)}</b>
                  <span className="masar-meta">
                    <Link to={`/merchant?order=${encodeURIComponent(h.orderId)}`} className="font-semibold text-primary hover:underline" dir="ltr">{h.orderId}</Link>
                    {' · '}<span dir="ltr">{formatDate(h.at)}</span>
                    {h.outcome && <b className={['PROBATION_OVER', 'REINSTATED'].includes(h.outcome) ? 'text-success' : 'text-danger'}> · {OUTCOME[h.outcome]}</b>}
                  </span>
                </div>
                <div className="text-end">
                  <b className={`text-lg ${h.delta < 0 ? 'text-danger' : 'text-success'}`} dir="ltr">{h.delta > 0 ? '+' : '−'}{Math.abs(h.delta)}</b>
                  <p className="masar-meta">بقى معاك {h.points}{h.delta > 0 && h.change < h.delta ? ' (الحد 100)' : ''}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {s.history.length > 6 && (
          <button type="button" className="btn btn-masar-outline min-h-9 justify-self-center text-sm" onClick={() => setAll((v) => !v)}>
            {all ? 'اعرض أقل' : `اعرض الكل (${s.history.length})`}
          </button>
        )}
      </section>

      <section className="card grid gap-3 p-5" aria-labelledby="points-rules">
        <h2 id="points-rules" className="text-lg">النقاط بتتحسب إزاي</h2>
        <p className="text-sm text-muted">كل محل بيبدأ بـ {s.max} نقطة، وده الحد الأقصى. الشكوى مابتخصمش غير لما العمليات تقرر إن المشكلة من عندك.</p>
        <ul className="grid gap-1.5 text-sm">
          {rules.map(([c, n]) => (
            <li key={c} className="flex justify-between gap-2"><span>{CATEGORY[c]}</span><b className="text-danger" dir="ltr">−{n}</b></li>
          ))}
          <li className="flex justify-between gap-2"><span>أي شكوى تانية من غلطك</span><b className="text-danger" dir="ltr">−{s.rules.otherCategory}</b></li>
          <li className="flex justify-between gap-2 border-t border-line pt-1.5"><span>تقييم 5 نجوم</span><b className="text-success" dir="ltr">+{s.rules.rating[5]}</b></li>
          <li className="flex justify-between gap-2"><span>تقييم 4 نجوم</span><b className="text-success" dir="ltr">+{s.rules.rating[4]}</b></li>
        </ul>
        <ul className="grid gap-1.5 rounded-btn bg-page p-3 text-sm">
          <li><b>{s.warnAt} أو أقل:</b> تحذير.</li>
          <li><b>{s.suspendAt} أو أقل:</b> إيقاف {s.suspendDays} أيام من غير طلبات جديدة.</li>
          <li><b>بعد الإيقاف:</b> أي شكوى من غلطك قبل ما ترجع فوق {s.warnAt} بتقفل الحساب نهائي.</li>
        </ul>
      </section>
    </div>
  );
}

const FAULTS = [
  { id: 'merchant', label: 'من المنتج', hint: 'بتنزّل تقييمك', tone: 'bg-danger', text: 'text-danger' },
  { id: 'courier', label: 'من المندوب', hint: 'مش بتأثر عليك', tone: 'bg-info', text: 'text-info' },
  { id: 'customer', label: 'من عند العميل', hint: 'مش بتأثر عليك', tone: 'bg-warning', text: 'text-ink' },
  { id: 'platform', label: 'من المنصة', hint: 'مش بتأثر عليك', tone: 'bg-muted', text: 'text-muted' },
];
const FAULT = Object.fromEntries(FAULTS.map((f) => [f.id, f]));

const FILTERS = [
  { id: 'all', label: 'الكل' },
  { id: 'affects', label: 'بتأثر على تقييمي' },
  { id: 'other', label: 'مابتأثرش' },
];

const level = (r) => (r >= 4.5 ? { text: 'ممتاز', tone: 'bg-success-soft text-success' }
  : r >= 3.5 ? { text: 'كويس', tone: 'bg-info-soft text-info' }
    : r >= 2.5 ? { text: 'محتاج تحسين', tone: 'bg-warning-soft text-ink' }
      : { text: 'ضعيف', tone: 'bg-danger-soft text-danger' });

// Five stars filled to the rating (e.g. 4.3 → four full and a third of the fifth).
function Stars({ value }) {
  return (
    <span className="relative inline-block text-3xl leading-none tracking-[0.15em]" role="img" aria-label={`${value} من 5 نجوم`}>
      <span className="text-line" aria-hidden="true">★★★★★</span>
      <span className="absolute inset-y-0 start-0 overflow-hidden whitespace-nowrap text-warning" style={{ width: `${(value / 5) * 100}%` }} aria-hidden="true">★★★★★</span>
    </span>
  );
}

function Tile({ label, value, hint, tone = '' }) {
  return (
    <div className="card p-4">
      <p className="text-muted">{label}</p>
      <p className={`masar-kpi mt-1 ${tone}`}>{value}</p>
      {hint && <p className="masar-meta mt-1">{hint}</p>}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="بنحمّل تقييمك">
      <div className="card h-40 animate-pulse bg-line/40" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="card h-24 animate-pulse bg-line/40" />)}</div>
    </div>
  );
}

export default function RatingPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all');

  const load = useCallback(async () => {
    setError(null);
    try { setData(await api.myFeedback()); } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const items = useMemo(() => [...(data?.items || [])].sort((a, b) => String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt))), [data]);
  const counts = useMemo(() => Object.fromEntries(FAULTS.map((f) => [f.id, items.filter((c) => c.fault === f.id).length])), [items]);
  const shown = items.filter((c) => filter === 'all' || (filter === 'affects' ? c.affectsRating : !c.affectsRating));

  if (error && !data) {
    return (
      <div className="card flex flex-wrap items-center justify-between gap-3 border-danger bg-danger-soft p-4 text-danger" role="alert">
        <span>تقييمك ماتحمّلش: {friendlyError(error)}</span>
        <button type="button" className="btn btn-masar-outline min-h-9 bg-card" onClick={load}>جرّب تاني</button>
      </div>
    );
  }
  if (!data) return <Skeleton />;

  const { rating, delivered, against } = data;
  const lvl = rating !== null ? level(rating) : null;
  const most = Math.max(1, ...Object.values(counts));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      {/* Points (shown once the server sends them) */}
      {data.standing && <><PointsCard standing={data.standing} onRatingPage /><PointsSection standing={data.standing} /></>}

      {/* The rating */}
      <section className="card grid gap-4 p-5 md:grid-cols-[auto_minmax(0,1fr)] md:items-center" aria-labelledby="rating-title">
        <h2 id="rating-title" className="sr-only">تقييمك</h2>
        {rating === null ? (
          <div className="flex items-center gap-4 md:col-span-2">
            <i className="bi bi-star text-5xl text-line" aria-hidden="true" />
            <div>
              <p className="text-xl font-bold">لسه مفيش تقييم ليك</p>
              <p className="text-muted">التقييم بيبدأ أول ما يتسلّم أول طلب ليك. كل محل بيبدأ من 5 من 5.</p>
            </div>
          </div>
        ) : (
          <>
            <div className="grid justify-items-center gap-1 text-center md:border-e md:border-line md:pe-8">
              <p className="text-5xl font-extrabold" dir="ltr">{rating.toFixed(1)}<span className="text-xl text-muted"> / 5</span></p>
              <Stars value={rating} />
              <span className={`mt-1 rounded-full px-3 py-0.5 text-sm font-bold ${lvl.tone}`}>{lvl.text}</span>
            </div>
            <div className="grid gap-2">
              <p className="font-semibold">تقييمك بيتحسب من الشكاوى اللي العمليات أثبتت إن المشكلة فيها من المنتج.</p>
              <p className="text-muted">
                من <b className="text-ink">{delivered}</b> طلب اتسلّم، {against
                  ? <><b className="text-danger">{against}</b> شكوى كانت من المنتج.</>
                  : 'مفيش ولا شكوى كانت من المنتج.'}
              </p>
              <p className="masar-meta rounded-btn bg-page p-2" dir="rtl">
                الحساب: <span dir="ltr" className="inline-block">5 × (1 − {against} ÷ {delivered}) = <b>{rating.toFixed(1)}</b></span>
              </p>
            </div>
          </>
        )}
      </section>

      {/* Numbers */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="طلبات اتسلّمت" value={delivered} hint="اللي التقييم بيتحسب منها" />
        <Tile label="شكاوى اتراجعت" value={items.length} hint="العمليات حددت سببها" />
        <Tile label="من المنتج" value={against} hint="بتنزّل تقييمك" tone={against ? 'text-danger' : ''} />
        <Tile label="مش من المنتج" value={items.length - against} hint="مابتأثرش على تقييمك" tone="text-success" />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Reviewed complaints */}
        <section className="card grid gap-3 p-5" aria-labelledby="rating-list">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="rating-list" className="text-lg">شكاوى العملاء اللي اتراجعت</h2>
            <div className="flex gap-1 rounded-btn bg-page p-1" role="group" aria-label="فلتر الشكاوى">
              {FILTERS.map((f) => (
                <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}
                  className={`btn min-h-8 px-3 text-sm ${filter === f.id ? 'btn-masar-primary' : 'text-muted hover:text-ink'}`}>{f.label}</button>
              ))}
            </div>
          </div>
          {shown.length === 0 ? (
            <p className="rounded-btn bg-page p-4 text-center text-muted">
              {items.length === 0 ? 'مفيش شكاوى من عملاء اتراجعت لحد دلوقتي.' : 'مفيش شكاوى في الفلتر ده.'}
            </p>
          ) : (
            <ul className="grid gap-2">
              {shown.map((c) => {
                const f = FAULT[c.fault] || { label: c.fault, text: 'text-muted' };
                return (
                  <li key={c.id} className={`rounded-btn border p-3 ${c.affectsRating ? 'border-danger/40' : 'border-line'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <b>{CATEGORY[c.category] || c.category}</b>
                      <span className={`text-sm font-semibold ${f.text}`}>
                        <i className={`bi ${c.affectsRating ? 'bi-arrow-down-circle' : 'bi-shield-check'} me-1`} aria-hidden="true" />
                        المشكلة {f.label} · {c.affectsRating ? 'بتأثر على تقييمك' : 'مابتأثرش'}
                      </span>
                    </div>
                    {c.message && <p className="mt-1 whitespace-pre-wrap">{c.message}</p>}
                    {c.resolution && <p className="mt-1 text-sm"><span className="text-muted">قرار العمليات:</span> {c.resolution}</p>}
                    <p className="masar-meta mt-1">
                      <Link to={`/merchant?order=${encodeURIComponent(c.orderId)}`} className="font-semibold text-primary hover:underline" dir="ltr">{c.orderId}</Link>
                      {' · '}<span dir="ltr">{formatDate(c.updatedAt || c.createdAt)}</span>
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="grid gap-5">
          {/* Who was at fault */}
          <section className="card grid gap-3 p-5" aria-labelledby="rating-faults">
            <h2 id="rating-faults" className="text-lg">المشكلة كانت من مين؟</h2>
            <ul className="grid gap-3">
              {FAULTS.map((f) => (
                <li key={f.id} className="grid gap-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span><b>{f.label}</b> <span className="masar-meta">· {f.hint}</span></span>
                    <b>{counts[f.id]}</b>
                  </div>
                  <div className="h-2 rounded-full bg-page" aria-hidden="true">
                    <div className={`h-2 rounded-full ${f.tone}`} style={{ width: `${(counts[f.id] / most) * 100}%`, minWidth: counts[f.id] ? 8 : 0 }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* How to keep it high */}
          <section className="card grid gap-2 p-5" aria-labelledby="rating-tips">
            <h2 id="rating-tips" className="text-lg">تحافظ على تقييمك إزاي</h2>
            <ul className="grid gap-2 text-sm">
              <li className="flex gap-2"><i className="bi bi-check2-square mt-0.5 text-primary" aria-hidden="true" />راجع الأصناف والكمية قبل ما تسلّم الطلب للمندوب.</li>
              <li className="flex gap-2"><i className="bi bi-box-seam mt-0.5 text-primary" aria-hidden="true" />اقفل التغليف كويس، خصوصًا الأكل والحاجات اللي بتتكسر.</li>
              <li className="flex gap-2"><i className="bi bi-chat-dots mt-0.5 text-primary" aria-hidden="true" />لو شايف إن قرار شكوى مش مظبوط، ابعت للعمليات من «راسل العمليات».</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
