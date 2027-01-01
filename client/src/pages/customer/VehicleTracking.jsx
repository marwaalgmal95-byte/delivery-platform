/* ============================================================
   VehicleTracking.jsx — صفحة «تابع طلب العربية» للعميل
   ------------------------------------------------------------
   المسار: /vehicle/track/:token — صفحة عامة، مش محتاجة تسجيل دخول.
   اللينك هو اللي بيرجعه السيرفر مع الطلب (trackingPath) بعد
   POST /api/vehicle-requests. التوكن هو اللي بيفتح الصفحة،
   مش رقم الطلب — نفس قاعدة تتبع طلبات التوصيل.

   البيانات: GET /api/track/vehicle/:token ← api.trackVehicle(token)
   السيرفر مش بيرجّع أي رقم تليفون ولا عمولة المنصة، بس:
   الحالة، المندوب اللي خد الطلب، النقطتين، الميعاد، والسعر التقديري.

   الصفحة بتتحدث كل ٣٠ ثانية طول ما الطلب لسه شغال (OPEN / ASSIGNED)
   والصفحة ظاهرة قدام العميل.

   نفس نظام تصميم مسار: توكنز Tailwind v4 (bg-card، border-line،
   text-ink، text-muted، bg-primary، rounded-card، rounded-btn)،
   عربي RTL، وزراير 48px على الموبايل.
   ============================================================ */

import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../shared/api.js";
import { governorateName } from "../../shared/governorates.js";
import { fitView } from "../../shared/mapView.js";
import MasarMap from "../../shared/MasarMap.jsx";

const CARD = "rounded-card border border-line bg-card shadow-card";
const REFRESH_MS = 30000;

const VEHICLE = {
  bicycle: "دراجة",
  motorcycle: "دراجة نارية",
  car: "عربية",
  quarter_truck: "ربع نقل",
  half_truck: "نص نقل",
};

/* الحالة بلغة العميل — مش بلغة السيرفر */
const STATUS = {
  OPEN: {
    icon: "bi-hourglass-split",
    tone: "bg-warning",
    title: "بندوّر على مندوب",
    text: "طلبك اتبعت للمناديب اللي معاهم نفس العربية في محافظتك. أول ما حد ياخده هتشوف اسمه هنا.",
  },
  ASSIGNED: {
    icon: "bi-truck",
    tone: "bg-primary",
    title: "المندوب خد طلبك",
    text: "المندوب مسؤول عن النقل دلوقتي، وهيجي يستلم البضاعة من نقطة التحميل.",
  },
  COMPLETED: {
    icon: "bi-check2-circle",
    tone: "bg-success",
    title: "النقل خلص",
    text: "البضاعة وصلت لنقطة التسليم. شكرًا إنك طلبت عن طريق مسار.",
  },
  CANCELLED: {
    icon: "bi-x-circle",
    tone: "bg-muted",
    title: "الطلب اتلغى",
    text: "الطلب ده مش شغال. لو محتاج تنقل حاجة تانية، اطلب عربية من جديد.",
  },
};

const OPEN = ["OPEN", "ASSIGNED"];

/* مراحل الطلب — بنعرضها من الحالة والتواريخ المحفوظة على الطلب */
const STEPS = [
  { key: "OPEN", label: "اتسجل", hint: "طلبك وصلنا" },
  { key: "ASSIGNED", label: "مندوب خده", hint: "المندوب مسؤول عن النقل" },
  { key: "COMPLETED", label: "خلص النقل", hint: "البضاعة اتسلّمت" },
];

const money = (n) =>
  `${Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })} ج.م`;

const whenFmt = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
  timeZone: "Africa/Cairo",
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "numeric",
  minute: "2-digit",
});

const clockFmt = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
  timeZone: "Africa/Cairo",
  hour: "numeric",
  minute: "2-digit",
});

function when(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : whenFmt.format(d);
}

function clock(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : clockFmt.format(d);
}

/* «آخر تحديث من ٥ ثواني» — بيتحرك لوحده من غير ما نعيد التحميل */
function LastUpdate({ at }) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);

  const s = Math.max(0, Math.round((now - at) / 1000));
  const text = s < 10 ? "دلوقتي" : s < 60 ? `من ${s} ثانية` : `من ${Math.floor(s / 60)} دقيقة`;

  return <p className="masar-meta text-center">آخر تحديث {text}</p>;
}

/* سطر في قايمة المراحل */
function Step({ label, hint, at, done, current }) {
  return (
    <li className="flex gap-2.5">
      <span
        aria-hidden="true"
        className={
          "mt-[2px] flex h-5 w-5 shrink-0 items-center justify-center rounded-full " +
          (done ? "bg-success text-white" : current ? "bg-primary text-white" : "border border-line bg-card")
        }
      >
        {done && <i className="bi bi-check" aria-hidden="true" />}
      </span>

      <div className="min-w-0 flex-1 pb-3 last:pb-0">
        <div className={"text-[13px] font-semibold " + (done || current ? "" : "text-muted")}>{label}</div>
        <div className="text-xs text-muted">
          {at ? clock(at) : hint}
          {at && <span className="sr-only"> — تم</span>}
        </div>
      </div>
    </li>
  );
}

/* حالة «اللينك مش مظبوط» */
function LinkNotFound() {
  return (
    <div className="mx-auto max-w-xl py-2">
      <section className={CARD + " grid justify-items-center gap-3 p-6 text-center"}>
        <i className="bi bi-search text-4xl text-muted" aria-hidden="true" />
        <h1 className="text-lg font-bold">مش لاقيين الطلب</h1>
        <p className="max-w-[42ch] text-xs leading-[1.8] text-muted">
          اللينك ممكن يكون ناقص، أو الطلب مش موجود. ارجع للرسالة اللي فيها لينك التتبع
          وافتحه كامل، أو اطلب عربية من جديد.
        </p>
        <Link to="/vehicle" className="btn btn-masar-primary btn-touch w-full">
          <i className="bi bi-truck" aria-hidden="true" />
          اطلب عربية
        </Link>
      </section>
    </div>
  );
}

export default function VehicleTracking() {
  const { token } = useParams();
  return <Tracking key={token} token={token} />; // لينك جديد = صفحة نضيفة
}

function Tracking({ token }) {
  const [job, setJob] = useState(null);
  const [problem, setProblem] = useState(""); // '' | 'missing' | 'offline'
  const [loadedAt, setLoadedAt] = useState(0);
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const next = await api.trackVehicle(token);
      if (!alive.current) return;
      setJob(next);
      setLoadedAt(Date.now());
      setProblem("");
    } catch (e) {
      if (alive.current) setProblem(e.status === 404 ? "missing" : "offline");
    }
  }, [token]);

  const open = !job || OPEN.includes(job.status);

  useEffect(() => {
    alive.current = true;
    load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  /* تحديث تلقائي طول ما الطلب ممكن يتغير والعميل فاتح الصفحة */
  useEffect(() => {
    if (!open || problem === "missing") return undefined;
    const tick = () => {
      if (document.visibilityState === "visible") load();
    };
    const timer = setInterval(tick, REFRESH_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [open, problem, load]);

  if (problem === "missing") return <LinkNotFound />;

  if (!job && problem) {
    return (
      <div className="mx-auto max-w-xl py-2">
        <section className={CARD + " grid justify-items-center gap-3 p-6 text-center"} role="alert">
          <i className="bi bi-wifi-off text-4xl text-muted" aria-hidden="true" />
          <h1 className="text-lg font-bold">مش عارفين نوصل للسيرفر</h1>
          <p className="text-xs text-muted">اتأكد من النت وجرّب تاني.</p>
          <button type="button" className="btn btn-masar-primary btn-touch" onClick={load}>
            جرّب تاني
          </button>
        </section>
      </div>
    );
  }

  if (!job) {
    return (
      <div className="mx-auto grid max-w-xl gap-4 py-2" aria-busy="true" aria-label="بنحمّل الطلب">
        <div className={CARD + " h-36 animate-pulse bg-page"} />
        <div className={CARD + " h-56 animate-pulse bg-page"} />
      </div>
    );
  }

  const st = STATUS[job.status] || STATUS.OPEN;
  const courier = job.courier;
  const cancelled = job.status === "CANCELLED";
  const reached = cancelled ? -1 : STEPS.findIndex((s) => s.key === job.status);
  const stepTimes = { OPEN: job.createdAt, ASSIGNED: job.assignedAt, COMPLETED: job.closedAt };

  const markers = [
    job.pickupLocation?.lat != null && {
      id: "pickup",
      ...job.pickupLocation,
      kind: "available",
      label: "التحميل: " + job.pickupAddress,
    },
    job.dropoffLocation?.lat != null && {
      id: "dropoff",
      ...job.dropoffLocation,
      kind: "place",
      label: "التسليم: " + job.dropoffAddress,
    },
    courier?.location?.lat != null && {
      id: "courier",
      ...courier.location,
      kind: "moving",
      label: courier.name,
    },
  ].filter(Boolean);

  return (
    <div className="mx-auto grid max-w-xl gap-4 py-2">
      {/* ===== الحالة دلوقتي ===== */}
      <section className={CARD + " p-5"} aria-live="polite">
        <div className="flex items-start gap-3">
          <span
            className={
              "grid h-12 w-12 shrink-0 place-items-center rounded-full text-2xl text-white " + st.tone
            }
            aria-hidden="true"
          >
            <i className={"bi " + st.icon} />
          </span>

          <div className="min-w-0">
            <h1 className="text-lg font-bold">{st.title}</h1>
            <p className="mt-1 text-xs leading-[1.8] text-muted">{st.text}</p>
          </div>
        </div>

        <p className="mt-4 flex flex-wrap justify-between gap-2 border-t border-line pt-3 text-xs">
          <span className="font-semibold">
            نقل بضاعة · {VEHICLE[job.vehicleType] || job.vehicleType}
          </span>
          <span className="text-muted">
            طلب رقم <bdi className="font-semibold text-ink">{job.id}</bdi>
          </span>
        </p>
      </section>

      {/* ===== المندوب اللي خد الطلب ===== */}
      {courier && job.status !== "CANCELLED" && (
        <section className={CARD + " grid gap-3 p-5"}>
          <div className="flex items-center gap-3">
            <span
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-navy text-lg font-bold text-white"
              aria-hidden="true"
            >
              {courier.name?.trim()[0]}
            </span>

            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold">{courier.name}</h2>
              <p className="text-xs text-muted">
                {VEHICLE[courier.vehicleType] || "مندوب مسار"}
                {job.assignedAt && ` · خد الطلب ${clock(job.assignedAt)}`}
              </p>
            </div>

            {courier.ratingAvg > 0 && (
              <span className="text-sm font-bold">
                <i className="bi bi-star-fill me-1 text-warning" aria-hidden="true" />
                {courier.ratingAvg}
                <span className="sr-only"> من 5</span>
              </span>
            )}
          </div>

          {markers.length > 0 && (
            <MasarMap markers={markers} {...fitView(markers)} height={220} />
          )}

          <p className="text-xs leading-[1.8] text-muted">
            أرقام التليفونات مش بتتعرض هنا. لو محتاج تتكلم مع المندوب، العمليات بتوصلك بيه.
          </p>
        </section>
      )}

      {/* ===== المراحل ===== */}
      <section className={CARD + " p-5"}>
        <h2 className="mb-3 text-base font-semibold">مراحل الطلب</h2>

        {cancelled ? (
          <p className="text-xs text-muted">الطلب اتلغى قبل ما يخلص.</p>
        ) : (
          <ol className="grid">
            {STEPS.map((s, i) => (
              <Step
                key={s.key}
                label={s.label}
                hint={s.hint}
                at={stepTimes[s.key]}
                done={i < reached}
                current={i === reached}
              />
            ))}
          </ol>
        )}
      </section>

      {/* ===== تفاصيل النقلة ===== */}
      <section className={CARD + " p-5"}>
        <h2 className="mb-3 text-base font-semibold">تفاصيل النقلة</h2>

        <dl className="grid gap-2 text-xs">
          <div className="flex justify-between gap-4">
            <dt className="shrink-0 text-muted">التحميل من</dt>
            <dd className="text-end font-semibold">{job.pickupAddress}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="shrink-0 text-muted">التسليم في</dt>
            <dd className="text-end font-semibold">{job.dropoffAddress}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="shrink-0 text-muted">المحافظة</dt>
            <dd>{governorateName(job.governorate)}</dd>
          </div>
          {job.cargoDescription && (
            <div className="flex justify-between gap-4">
              <dt className="shrink-0 text-muted">اللي هيتنقل</dt>
              <dd className="text-end">{job.cargoDescription}</dd>
            </div>
          )}
          <div className="flex justify-between gap-4">
            <dt className="shrink-0 text-muted">ميعاد النقل</dt>
            <dd>{when(job.scheduledAt)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="shrink-0 text-muted">المسافة</dt>
            <dd>{job.distanceKm} كم</dd>
          </div>
          <div className="flex justify-between gap-4 border-t border-line pt-2 text-sm font-bold">
            <dt>السعر التقديري</dt>
            <dd className="text-primary">{money(job.estimatedPrice)}</dd>
          </div>
        </dl>

        <p className="mt-2 text-xs leading-[1.8] text-muted">
          السعر تقديري وبيتحسب على المسافة ونوع العربية، ومفيش دفع على الموقع.
        </p>
      </section>

      {problem === "offline" && (
        <p className="text-center text-xs text-danger" role="status">
          النت قطع. بنعرض آخر حالة وصلتنا.
        </p>
      )}

      {open && <LastUpdate key={loadedAt} at={loadedAt} />}
    </div>
  );
}
