// OWNER: Team Leader — customer tracking. Route: /track/:orderId (public, no account).
// Shows the stage, the map while the courier is on the way, the delivery code when the server asks for one,
// and turns into the rating card once the order is delivered. Never shows a phone number.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../../shared/api.js';
import { governorateName } from '../../shared/governorates.js';
import MasarMap from '../../shared/MasarMap.jsx';
import { STATUS_COLORS } from '../../shared/statusColors.js';
import OrderNotFound from './OrderNotFound.jsx';
import RateDelivery from './RateDelivery.jsx';
import TrackingSteps from './TrackingSteps.jsx';

const REFRESH_MS = 30000;
const VEHICLE = { bicycle: 'عجلة', motorcycle: 'موتوسيكل', car: 'عربية', quarter_truck: 'ربع نقل', half_truck: 'نص نقل' };
// What each status means to the customer, in plain words.
const NOW = {
  CREATED: { icon: 'bi-hourglass-split', title: 'بندوّر على مندوب', text: 'طلبك وصلنا، وهيتحدد له مندوب قريب من المحل.' },
  ASSIGNED: { icon: 'bi-bag-check', title: 'المندوب رايح يستلم طلبك', text: 'أول ما يتحرك من المحل هتشوفه هنا.' },
  IN_DELIVERY: { icon: 'bi-truck', title: 'طلبك في الطريق', text: 'خلي تليفونك قريب منك، المندوب جايلك.' },
  DELAYED: { icon: 'bi-clock-history', title: 'هيتأخر شوية', text: 'طلبك لسه مع المندوب وجاي. معلش على التأخير.' },
  DELIVERED: { icon: 'bi-check2-circle', title: 'طلبك اتسلّم', text: 'شكرًا إنك طلبت عن طريق مسار.' },
  RETURNED: { icon: 'bi-arrow-return-left', title: 'الطلب رجع للمحل', text: 'التوصيل ما تمّش. كلّم المحل لو عايز تطلب تاني.' },
  CANCELLED: { icon: 'bi-x-circle', title: 'الطلب اتلغى', text: 'مش هيوصلك مندوب. كلّم المحل لو محتاج حاجة.' },
};
const ON_THE_WAY = ['ASSIGNED', 'IN_DELIVERY', 'DELAYED'];
const OPEN = ['CREATED', ...ON_THE_WAY];

const money = (n) => `${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ج.م`;
// Centre and zoom that keep both points in view (degrees are enough here: every trip is inside one governorate).
function view(points) {
  const [a, b = a] = points;
  const gap = Math.max(Math.abs(a.lat - b.lat), Math.abs(a.lng - b.lng), 0.01);
  return { center: [(a.lat + b.lat) / 2, (a.lng + b.lng) / 2], zoom: Math.max(8, Math.min(14, Math.floor(7.3 - Math.log2(gap)))) };
}
const ago = (s) => (s < 10 ? 'دلوقتي' : s < 60 ? `من ${s} ثانية` : `من ${Math.floor(s / 60)} دقيقة`);

function LastUpdate({ at }) {
  const [now, setNow] = useState(at);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);
  return <p className="masar-meta text-center">آخر تحديث {ago(Math.max(0, Math.round((now - at) / 1000)))}</p>;
}

export default function CustomerTracking() {
  const { orderId } = useParams();
  return <Tracking key={orderId} id={orderId} />; // a new number starts clean
}

function Tracking({ id }) {
  const [order, setOrder] = useState(null);
  const [problem, setProblem] = useState(''); // '' | 'missing' | 'offline'
  const [loadedAt, setLoadedAt] = useState(0);
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const next = await api.track(id);
      if (!alive.current) return;
      setOrder(next);
      setLoadedAt(Date.now());
      setProblem('');
    } catch (e) {
      if (alive.current) setProblem(e.status === 404 ? 'missing' : 'offline');
    }
  }, [id]);

  const open = !order || OPEN.includes(order.status);
  useEffect(() => {
    alive.current = true;
    load();
    return () => { alive.current = false; };
  }, [load]);
  // Refresh while the order can still change and someone is looking at the page.
  useEffect(() => {
    if (!open || problem === 'missing') return undefined;
    const tick = () => { if (document.visibilityState === 'visible') load(); };
    const timer = setInterval(tick, REFRESH_MS);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [open, problem, load]);

  if (problem === 'missing') return <OrderNotFound id={id} />;
  if (!order && problem) {
    return (
      <section className="card grid justify-items-center gap-3 p-6 text-center" role="alert">
        <i className="bi bi-wifi-off text-4xl text-muted" aria-hidden="true" />
        <h1>مش عارفين نوصل للسيرفر</h1>
        <p className="text-muted">اتأكد من النت وجرّب تاني. أول فتحة ممكن تاخد لحد دقيقة.</p>
        <button type="button" className="btn btn-masar-primary btn-touch" onClick={load}>جرّب تاني</button>
      </section>
    );
  }
  if (!order) return <div className="grid gap-4" aria-busy="true" aria-label="بنحمّل الطلب"><div className="card h-36 animate-pulse bg-line/40" /><div className="card h-64 animate-pulse bg-line/40" /></div>;

  const now = NOW[order.status] || NOW.CREATED;
  const courier = order.courier;
  const markers = [
    order.location && { id: 'home', ...order.location, kind: 'place', label: 'مكان التسليم' },
    courier?.location && { id: 'courier', ...courier.location, kind: order.status === 'DELAYED' ? 'late' : 'moving', label: courier.name },
  ].filter(Boolean);
  const total = (order.amount || 0) + (order.deliveryFee || 0);
  const paid = order.paymentMethod === 'CARD';

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <section className="card p-5" aria-live="polite">
        <div className="flex items-start gap-3">
          <span className="grid size-12 flex-none place-items-center rounded-full text-2xl text-white" style={{ background: STATUS_COLORS[order.status] }}>
            <i className={`bi ${now.icon}`} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1>{now.title}</h1>
            <p className="mt-1 text-muted">{now.text}</p>
          </div>
        </div>
        <p className="mt-4 flex flex-wrap justify-between gap-2 border-t border-line pt-3">
          <span>{order.merchantName}</span><span className="text-muted">طلب رقم <bdi>{order.id}</bdi></span>
        </p>
      </section>

      {order.status === 'DELIVERED' && <RateDelivery id={id} courierName={courier?.name} rated={order.rated} />}

      {order.deliveryCode && (
        <section className="card border-primary p-5 text-center">
          <h2>كود التسليم</h2>
          <p className="my-2 text-4xl font-extrabold tracking-[0.3em] text-primary" dir="ltr">{order.deliveryCode}</p>
          <p className="text-muted">قوله للمندوب بعد ما تستلم طلبك، مش قبل كده.</p>
        </section>
      )}

      <section className="card p-5">
        <h2 className="mb-4">مراحل الطلب</h2>
        <TrackingSteps order={order} />
      </section>

      {ON_THE_WAY.includes(order.status) && courier && (
        <section className="card grid gap-3 p-5">
          <div className="flex items-center gap-3">
            <span className="grid size-11 flex-none place-items-center rounded-full bg-navy text-lg font-bold text-white" aria-hidden="true">{courier.name?.trim()[0]}</span>
            <div className="min-w-0 flex-1">
              <h2>{courier.name}</h2>
              <p className="text-muted">{VEHICLE[courier.vehicleType] || 'مندوب مسار'}</p>
            </div>
            {courier.ratingAvg > 0 && <span className="font-bold"><i className="bi bi-star-fill me-1 text-warning" aria-hidden="true" />{courier.ratingAvg}<span className="sr-only"> من 5</span></span>}
          </div>
          {markers.length > 0 && <MasarMap markers={markers} {...view(markers)} height={240} />}
        </section>
      )}

      <section className="card p-5">
        <h2 className="mb-3">تفاصيل الطلب</h2>
        <dl className="grid gap-2">
          <div className="flex justify-between gap-4"><dt className="text-muted">الاسم</dt><dd>{order.customerName}</dd></div>
          <div className="flex justify-between gap-4"><dt className="flex-none text-muted">العنوان</dt><dd className="text-end">{order.address}، {governorateName(order.governorate)}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">تمن الطلب</dt><dd>{money(order.amount)}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">التوصيل</dt><dd>{money(order.deliveryFee)}</dd></div>
          {!['RETURNED', 'CANCELLED'].includes(order.status) && (
            <div className="flex justify-between gap-4 border-t border-line pt-2 text-base font-bold"><dt>{paid ? 'مدفوع بالفيزا' : order.status === 'DELIVERED' ? 'المدفوع' : 'هتدفع عند الاستلام'}</dt><dd>{money(total)}</dd></div>
          )}
        </dl>
      </section>

      {problem === 'offline' && <p className="text-center text-danger" role="status">النت قطع. بنعرض آخر حالة وصلتنا.</p>}
      {open && <LastUpdate key={loadedAt} at={loadedAt} />}
    </div>
  );
}
