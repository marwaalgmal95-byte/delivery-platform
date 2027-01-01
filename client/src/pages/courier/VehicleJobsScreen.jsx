/* ============================================================
   VehicleJobsScreen.jsx — تاب «نقل البضاعة» جوه تطبيق المندوب
   ------------------------------------------------------------
   ده التاب الخامس في CourierApp.jsx: طلبات نقل البضاعة بالعربيات.
   الملف مستقل لوحده عشان ما نلمسش الشاشة الكبيرة (2166 سطر)،
   فمحتاج بس 3 سطور في CourierApp.jsx (الاستيراد + التاب + العرض).

   اللي بيعمله:
   - الطلبات: GET /api/vehicle-requests  ← api.vehicleJobs()
     السيرفر بيرجّع طلبات محافظتك اللي من نفس نوع عربيتك + طلباتك انت.
   - خد الطلب: PATCH /api/vehicle-requests/:id/assign ← api.takeVehicleJob(id)
   - خلصت النقل: PATCH /api/vehicle-requests/:id/status { COMPLETED }
     ← api.finishVehicleJob(id, "COMPLETED")
   - رجّع الطلب للقايمة: PATCH /api/vehicle-requests/:id/release
     ← api.releaseVehicleJob(id) — الـ endpoint ده في
     server/src/routes/public.js جوه vehicleRoutes.
   - زرار «متاح / غير متاح» بيستخدم نفس api.setMyAvailability بتاع
     الهيدر، وأي تغيير هنا بيظهر في الهيدر على طول (onCourierChange).

   نفس نظام تصميم مسار: توكنز Tailwind v4 (bg-card، border-line،
   text-ink، rounded-card، rounded-btn، shadow-card)، عربي RTL،
   وزراير الإجراء الأساسية 48px (btn-touch) عشان الموبايل.
   ============================================================ */

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../shared/api.js";
import { fitView } from "../../shared/mapView.js";
import MasarMap from "../../shared/MasarMap.jsx";

/* شكل الكارت في نظام مسار — نفس CARD اللي في CourierApp.jsx */
const CARD = "flex flex-col rounded-card border border-line bg-card shadow-card";

/* أسماء العربيات — نفس VEHICLE اللي في CourierApp.jsx */
const VEHICLE = {
  bicycle: "دراجة",
  motorcycle: "دراجة نارية",
  car: "عربية",
  quarter_truck: "ربع نقل",
  half_truck: "نص نقل",
};

/* اسم ولون كل حالة طلب نقل */
const JOB_STATUS = {
  OPEN: { label: "متاح", tone: "warning" },
  ASSIGNED: { label: "معايا", tone: "info" },
  COMPLETED: { label: "خلص", tone: "success" },
  CANCELLED: { label: "ملغي", tone: "muted" },
};

/* زرار «رجّع الطلب للقايمة» محتاج endpoint جديد في السيرفر
   (server/src/routes/public.js). لو لسه ما اتعملوش merge، خليها false
   والزرار هيختفي بدل ما يدّي رسالة خطأ. */
const RELEASE_ENABLED = true;

/* فلوس بتنسيق واحد في كل الشاشة */
const money = (n) =>
  `${Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })} ج.م`;

/* كل التواريخ بتتخزن UTC وبتتعرض بتوقيت القاهرة — نفس فورمات CourierApp */
const timeFmt = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
  timeZone: "Africa/Cairo",
  hour: "numeric",
  minute: "2-digit",
});
const dayFmt = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
  timeZone: "Africa/Cairo",
  day: "numeric",
  month: "long",
});
const keyFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/* «اليوم 2:41 م» / «بكرة 9:00 ص» / «19 ديسمبر 11:00 ص» */
function formatWhen(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";

  const key = keyFmt.format(d);
  const today = keyFmt.format(new Date());
  const tomorrow = keyFmt.format(new Date(Date.now() + 86400000));
  const yesterday = keyFmt.format(new Date(Date.now() - 86400000));

  if (key === today) return "اليوم · " + timeFmt.format(d);
  if (key === tomorrow) return "بكرة · " + timeFmt.format(d);
  if (key === yesterday) return "أمس · " + timeFmt.format(d);
  return dayFmt.format(d) + " · " + timeFmt.format(d);
}

/* رسالة مفهومة لكل كود خطأ بيرجعه السيرفر */
function actionErrorMessage(e) {
  const map = {
    VEHICLE_MISMATCH: "الطلب ده محتاج نوع عربية تاني — بنحدّث القايمة حالًا.",
    NOT_FOUND: "الطلب اتاخد من مندوب تاني أو اتشال من القايمة — بنحدّث حالًا.",
    REQUEST_TAKEN: "مندوب تاني سبقك وخد الطلب — بنحدّث القايمة.",
    OTHER_GOVERNORATE: "الطلب ده في محافظة تانية.",
    COURIER_ON_DELIVERY: "معاك طلب توصيل شغال — خلّصه الأول وبعدها تقدر تاخد طلب نقل.",
    COURIER_UNAVAILABLE: "خليك «متاح للتوصيل» الأول عشان تقدر تاخد طلب.",
    CASH_LIMIT_REACHED: "وصلت لحد الكاش المسموح بيه — لازم تسوية مع العمليات الأول.",
    UNAUTHORIZED: "الجلسة خلصت — بنسجّل الدخول تاني.",
    TIMEOUT: "السيرفر ماردش — جرّب تاني.",
  };
  if (e.status === 401) return "الجلسة خلصت — سجّل دخول تاني.";
  return map[e.code] || e.message || "حصلت مشكلة، جرّب تاني.";
}

/* عمولة المنصة: جاية محسوبة مع الطلب من السيرفر. الطلبات القديمة اللي قبل
   ما نضيف العمولة بنحسبها من نسبة الأسعار اللي راجعة في /vehicle-requests/pricing. */
function commissionOf(job, price, pct) {
  if (typeof job.commission === "number") return job.commission;
  if (price == null || !pct) return null;
  return Math.round(price * pct) / 100;
}

function netOf(job, price, commission) {
  if (typeof job.courierNet === "number") return job.courierNet;
  if (price == null || commission == null) return null;
  return Math.round((price - commission) * 100) / 100;
}

/* سطر «عمولة المنصة / صافي اللي هيوصلك» تحت السعر التقديري */
function MoneyBreakdown({ price, commission, net, pct }) {
  if (price == null) return null;

  return (
    <div className="mt-2 grid gap-1 rounded-btn bg-page px-3 py-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted">
          عمولة المنصة{pct ? ` (${pct}%)` : ""}
        </span>
        <span className="font-semibold">
          {commission == null ? "—" : money(commission)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted">صافي اللي هيوصلك</span>
        <span className="font-bold text-success">
          {net == null ? "—" : money(net)}
        </span>
      </div>
    </div>
  );
}

/* ---------- الأيقونات (نفس ستايل أيقونات CourierApp) ---------- */
const icons = {
  truck: (
    <>
      <path d="M3 7h10v9H3z" />
      <path d="M13 11h3.5L20 14v2h-7" />
      <circle cx="7" cy="18.5" r="1.8" />
      <circle cx="17" cy="18.5" r="1.8" />
    </>
  ),
  box: (
    <>
      <path d="M21 8 12 3 3 8v8l9 5 9-5z" />
      <path d="M3 8l9 5 9-5M12 13v8" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  cash: (
    <>
      <rect x="2" y="6" width="20" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  check: <path d="M20 6 9 17l-5-5" />,
  x: <path d="M18 6 6 18M6 6l12 12" />,
  phone: (
    <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
  ),
  refresh: (
    <>
      <path d="M21 12a9 9 0 1 1-3.2-6.9" />
      <path d="M21 3v5h-5" />
    </>
  ),
  alert: (
    <>
      <path d="M12 3 2 20h20z" />
      <path d="M12 9v5M12 17h.01" />
    </>
  ),
};

function Icon({ name, size = 18, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {icons[name]}
    </svg>
  );
}

/* ---------- القطع الصغيرة ---------- */

/* شارة صغيرة (حالة الطلب / نوع العربية) */
function Chip({ tone = "info", children }) {
  const tones = {
    info: "bg-info-soft text-info",
    success: "bg-success-soft text-success",
    warning: "bg-warning-soft text-warning",
    danger: "bg-danger-soft text-danger",
    muted: "bg-page text-muted",
  };

  return (
    <span
      className={
        "inline-flex items-center gap-1 rounded-full px-2 py-[3px] text-xs font-semibold " +
        tones[tone]
      }
    >
      {children}
    </span>
  );
}

/* زرار بعرض كامل — نفس Button اللي في CourierApp.jsx */
function Button({
  variant = "primary",
  onClick,
  disabled = false,
  children,
  className = "",
  type = "button",
}) {
  const variants = {
    primary: "bg-primary text-white hover:bg-primary-hover border border-transparent",
    success: "bg-success text-white hover:opacity-90 border border-transparent",
    outline: "bg-card text-ink border border-line hover:bg-page",
    dangerOutline: "bg-card text-danger border border-danger/40 hover:bg-danger-soft",
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={
        "flex items-center justify-center gap-1 rounded-btn px-[14px] py-[9px] text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 " +
        variants[variant] +
        " " +
        className
      }
    >
      {children}
    </button>
  );
}

/* سطر «من كذا ← لكذا» زي كارت الطلب في شاشة الطلبات */
function Point({ kind, label, value, showLine = false }) {
  const isPickup = kind === "pickup";

  return (
    <div className="relative flex gap-2 pb-[14px] last:pb-0">
      {showLine && (
        <span
          aria-hidden="true"
          className="absolute start-[11px] top-[26px] h-[calc(100%-28px)] w-0 border-s-2 border-dashed border-line"
        />
      )}

      <span
        className={
          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full " +
          (isPickup ? "bg-success-soft text-success" : "bg-info-soft text-info")
        }
      >
        <Icon name="pin" size={13} />
      </span>

      <div className="min-w-0">
        <div className="text-xs text-muted">{label}</div>
        <div className="text-[13px] font-semibold">{value}</div>
      </div>
    </div>
  );
}

/* حالة فاضية */
function EmptyState({ icon = "truck", title, hint, action }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-btn border border-dashed border-line bg-page px-4 py-8 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-card text-muted shadow-card">
        <Icon name={icon} size={20} />
      </span>
      <div className="text-sm font-semibold">{title}</div>
      {hint && <div className="max-w-[38ch] text-xs text-muted">{hint}</div>}
      {action}
    </div>
  );
}

/* مفتاح متاح / غير متاح — نفس Switch اللي في CourierApp.jsx */
function Switch({ checked, onChange, label, hint, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={
        "flex w-full items-center justify-between gap-3 rounded-btn border border-line bg-page px-3 py-2.5 text-start transition-colors " +
        (disabled ? "opacity-60" : "hover:bg-card")
      }
    >
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="mt-[1px] block text-xs text-muted">{hint}</span>}
      </span>

      <span
        className={
          "relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors " +
          (checked ? "bg-success" : "bg-line")
        }
      >
        <span
          className={
            "absolute top-[2px] h-[18px] w-[18px] rounded-full bg-card shadow transition-all " +
            (checked ? "start-[18px]" : "start-[2px]")
          }
        />
      </span>
    </button>
  );
}

/* ---------- كارت طلب متاح (لسه محدش خده) ---------- */
function OpenJobCard({ job, price, commission, net, pct, busy, onTake }) {
  return (
    <section className={CARD + " self-start"}>
      <div className="flex grow flex-col p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-base font-bold">طلب نقل بضاعة</h3>
          <Chip tone="warning">متاح</Chip>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className="flex items-center gap-1 font-semibold text-ink">
            <Icon name="truck" size={13} />
            {VEHICLE[job.vehicleType] || job.vehicleType}
          </span>
          <span className="flex items-center gap-1">
            <Icon name="clock" size={13} />
            {formatWhen(job.scheduledAt)}
          </span>
          <span className="flex items-center gap-1">
            <Icon name="pin" size={13} />
            {job.distanceKm} كم
          </span>
        </div>

        <Point kind="pickup" label="التحميل من" value={job.pickupAddress} showLine />
        <Point kind="dropoff" label="التسليم في" value={job.dropoffAddress} />

        {job.cargoDescription && (
          <div className="mt-2 flex items-start gap-1 rounded-btn bg-page px-3 py-2 text-xs text-muted">
            <Icon name="box" size={13} className="mt-[2px] shrink-0" />
            <span>{job.cargoDescription}</span>
          </div>
        )}

        <div className="mt-3 flex items-center justify-between gap-2 rounded-btn bg-warning-soft px-[10px] py-[9px] text-navy">
          <span className="flex items-center gap-1 text-xs font-medium">
            <Icon name="cash" size={15} />
            السعر التقديري
          </span>
          <span className="text-sm font-bold">
            {price == null ? "يتحدد مع العميل" : money(price)}
          </span>
        </div>

        <MoneyBreakdown price={price} commission={commission} net={net} pct={pct} />

        {/* رقم العميل بيظهر بعد ما تاخد الطلب بس — نفس قاعدة الطلبات */}
        <div className="mt-1 text-xs text-muted">
          بيانات العميل بتظهر بعد ما تاخد الطلب.
        </div>

        <div className="mt-auto pt-3">
          <Button
            variant="primary"
            className="btn-touch w-full"
            disabled={busy}
            onClick={() => onTake(job)}
          >
            <Icon name="truck" size={16} />
            {busy ? "بيتحجز..." : "خد الطلب"}
          </Button>
        </div>
      </div>
    </section>
  );
}

/* ---------- كارت طلب معايا ---------- */
function MyJobCard({ job, price, commission, net, pct, busy, onFinish, onRelease }) {
  const hasMap =
    job.pickupLocation?.lat != null && job.dropoffLocation?.lat != null;

  return (
    <section className={CARD + " self-start"}>
      <div className="flex grow flex-col p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-base font-bold">طلب نقل بضاعة</h3>
          <Chip tone="info">معايا</Chip>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className="flex items-center gap-1 font-semibold text-ink">
            <Icon name="truck" size={13} />
            {VEHICLE[job.vehicleType] || job.vehicleType}
          </span>
          <span className="flex items-center gap-1">
            <Icon name="clock" size={13} />
            {formatWhen(job.scheduledAt)}
          </span>
          <span className="flex items-center gap-1">
            <Icon name="pin" size={13} />
            {job.distanceKm} كم
          </span>
        </div>

        <Point kind="pickup" label="التحميل من" value={job.pickupAddress} showLine />
        <Point kind="dropoff" label="التسليم في" value={job.dropoffAddress} />

        {job.cargoDescription && (
          <div className="mt-2 flex items-start gap-1 rounded-btn bg-page px-3 py-2 text-xs text-muted">
            <Icon name="box" size={13} className="mt-[2px] shrink-0" />
            <span>{job.cargoDescription}</span>
          </div>
        )}

        {hasMap && (
          <div className="mt-3">
            <MasarMap
              height={170}
              {...fitView([job.pickupLocation, job.dropoffLocation])}
              markers={[
                {
                  id: "pickup",
                  lat: job.pickupLocation.lat,
                  lng: job.pickupLocation.lng,
                  kind: "available",
                  label: "التحميل: " + job.pickupAddress,
                },
                {
                  id: "dropoff",
                  lat: job.dropoffLocation.lat,
                  lng: job.dropoffLocation.lng,
                  kind: "place",
                  label: "التسليم: " + job.dropoffAddress,
                },
              ]}
            />
          </div>
        )}

        <div className="mt-3 flex items-center justify-between gap-2 rounded-btn bg-warning-soft px-[10px] py-[9px] text-navy">
          <span className="flex items-center gap-1 text-xs font-medium">
            <Icon name="cash" size={15} />
            السعر التقديري
          </span>
          <span className="text-sm font-bold">
            {price == null ? "يتحدد مع العميل" : money(price)}
          </span>
        </div>

        <MoneyBreakdown price={price} commission={commission} net={net} pct={pct} />

        {/* بيانات العميل — ظاهرة لأن الطلب بقى معايا */}
        <div className="mt-2 rounded-btn bg-info-soft px-3 py-2 text-xs text-navy">
          <div>
            العميل: <b>{job.contactName}</b>
          </div>
          {job.contactPhone && (
            <a
              href={"tel:" + job.contactPhone}
              className="mt-1 flex items-center justify-center gap-1 rounded-btn border border-primary px-[14px] py-[7px] text-xs font-semibold text-primary transition-colors hover:bg-primary-hover hover:text-white"
            >
              <Icon name="phone" size={14} />
              <span dir="ltr">{job.contactPhone}</span>
            </a>
          )}
        </div>

        <div className="mt-auto flex flex-col gap-2 pt-3">
          <Button
            variant="success"
            className="btn-touch w-full"
            disabled={busy}
            onClick={() => onFinish(job)}
          >
            <Icon name="check" size={16} />
            {busy ? "بيتحدث..." : "خلصت النقل"}
          </Button>

          {RELEASE_ENABLED && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onRelease(job)}
              className="w-full py-2 text-xs font-semibold text-muted underline disabled:opacity-60"
            >
              مش هقدر أنفّذ — رجّعه للقايمة
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/* ---------- سطر في «اللي خلص» ---------- */
function DoneRow({ job }) {
  const st = JOB_STATUS[job.status] || JOB_STATUS.COMPLETED;

  return (
    <div className="flex items-center justify-between gap-2 border-b border-line py-2 last:border-b-0">
      <div className="min-w-0">
        <div className="truncate text-[13px] font-semibold">
          {job.pickupAddress} ← {job.dropoffAddress}
        </div>
        <div className="text-xs text-muted">
          {formatWhen(job.scheduledAt)} · {job.distanceKm} كم
        </div>
      </div>
      <Chip tone={st.tone}>{st.label}</Chip>
    </div>
  );
}

/* ---------- التاب ---------- */
export default function VehicleJobsScreen({ courier, onCourierChange, onNotice }) {
  const [jobs, setJobs] = useState([]);
  const [pricing, setPricing] = useState({});
  const [commissionPct, setCommissionPct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("open");
  const [busyId, setBusyId] = useState(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const pricingAsked = useRef(false);

  /* ===== قراءة الطلبات ===== */
  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true);

    try {
      const list = await api.vehicleJobs();
      setJobs(Array.isArray(list) ? list : []);
      setError("");
    } catch (e) {
      if (e.status === 401) {
        window.location.assign("/login/courier");
        return;
      }
      if (!quiet) setError(actionErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  /* أسعار العربيات — بنستخدمها لو الطلب جاي من غير estimatedPrice
     (الطلبات القديمة في الديمو مش محسوب لها سعر). */
  useEffect(() => {
    if (pricingAsked.current) return;
    pricingAsked.current = true;

    api
      .vehiclePricing()
      .then((data) => {
        if (data?.pricing) setPricing(data.pricing);
        if (typeof data?.commissionPct === "number") setCommissionPct(data.commissionPct);
      })
      .catch(() => {
        /* من غير أسعار: بنكتب «يتحدد مع العميل» */
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /* تحديث كل 30 ثانية والشاشة ظاهرة — نفس قاعدة شاشة الطلبات */
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") load({ quiet: true });
    };
    const id = setInterval(tick, 30000);
    document.addEventListener("visibilitychange", tick);

    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [load]);

  /* ===== المشتقات ===== */
  const myId = courier?.id;
  const mine = jobs.filter((j) => myId && j.courierId === myId);
  const active = mine.filter((j) => j.status === "ASSIGNED");
  const done = mine.filter(
    (j) => j.status === "COMPLETED" || j.status === "CANCELLED"
  );
  const open = jobs
    .filter((j) => j.status === "OPEN" && !j.courierId)
    .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));

  /* السعر: اللي جاي من السيرفر، وإلا بنحسبه من جدول الأسعار */
  const priceOf = (job) => {
    if (typeof job.estimatedPrice === "number") return job.estimatedPrice;
    const p = pricing[job.vehicleType];
    if (!p || !job.distanceKm) return null;
    return Math.round((p.base + p.perKm * job.distanceKm) * 100) / 100;
  };

  const isAvailable = courier?.status === "AVAILABLE";
  const isBusyCourier = courier?.status === "BUSY";

  /* السعر + عمولة المنصة + الصافي — للسيرفر الأولوية لو محسوبين على الطلب */
  const moneyOf = (job) => {
    const price = priceOf(job);
    const commission = commissionOf(job, price, commissionPct);
    return { price, commission, net: netOf(job, price, commission) };
  };

  /* ===== الأكشنز ===== */
  async function act(job, request, successText) {
    setBusyId(job.id);
    onNotice?.(null);

    try {
      await request();
      await load({ quiet: true });
      if (successText) onNotice?.({ type: "success", text: successText });
      return true;
    } catch (e) {
      if (e.status === 401) {
        window.location.assign("/login/courier");
      } else {
        onNotice?.({ type: "error", text: actionErrorMessage(e) });
        await load({ quiet: true });
      }
      return false;
    } finally {
      setBusyId(null);
    }
  }

  const take = (job) => {
    const ok = window.confirm(
      `تاخد نقل ${VEHICLE[job.vehicleType] || ""} من «${job.pickupAddress}» لـ «${job.dropoffAddress}»؟`
    );
    if (!ok) return;

    act(job, () => api.takeVehicleJob(job.id), "الطلب بقى معاك — بيانات العميل ظهرت تحت.")
      .then((ok) => ok && setTab("mine"));
  };

  const finish = (job) => {
    const ok = window.confirm(
      `سلّمت البضاعة في «${job.dropoffAddress}» وخلصت النقل؟`
    );
    if (!ok) return;

    act(job, () => api.finishVehicleJob(job.id, "COMPLETED"), "تم إنهاء النقل ✅");
  };

  const release = (job) => {
    const ok = window.confirm(
      "ترجّع الطلب للقايمة؟ مندوب تاني هياخده، ومش هتقدر ترجّعه بعد كده."
    );
    if (!ok) return;

    act(job, () => api.releaseVehicleJob(job.id), "الطلب رجع للقايمة.");
  };

  async function toggleAvailability() {
    if (!courier || statusBusy) return;

    const next = isAvailable ? "OFFLINE" : "AVAILABLE";
    setStatusBusy(true);
    onNotice?.(null);

    try {
      const res = await api.setMyAvailability(next);
      const updated = res?.id ? res : { ...courier, status: next };
      onCourierChange?.(updated);
      onNotice?.({
        type: "success",
        text:
          next === "AVAILABLE"
            ? "بقيت متاح — طلبات النقل هتوصلك."
            : "بقيت غير متاح — مش هتوصلك طلبات جديدة.",
      });
    } catch (e) {
      onNotice?.({ type: "error", text: actionErrorMessage(e) });
    } finally {
      setStatusBusy(false);
    }
  }

  /* ===== العرض ===== */
  return (
    <div className="grid content-start gap-4">
      {/* ===== حالة العربية والتواجد ===== */}
      <section className={CARD + " self-start"}>
        <div className="p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">نقل البضاعة</h2>
            <Chip tone="info">
              <Icon name="truck" size={12} />
              {VEHICLE[courier?.vehicleType] || "عربيتك"}
            </Chip>
          </div>

          <p className="mb-3 max-w-[60ch] text-xs leading-[1.8] text-muted">
            الطلبات اللي بتظهرلك هنا من نفس نوع عربيتك وفي محافظتك انت بس.
            خد الطلب، كلّم العميل، وانقله من نقطة التحميل للتسليم.
          </p>

          <Switch
            checked={isAvailable}
            disabled={statusBusy || isBusyCourier}
            onChange={toggleAvailability}
            label={
              statusBusy
                ? "بيتحدث..."
                : isAvailable
                  ? "متاح للتوصيل"
                  : isBusyCourier
                    ? "مشغول في طلب"
                    : "غير متاح"
            }
            hint={
              isAvailable
                ? "طلبات النقل بتوصلك على طول."
                : isBusyCourier
                  ? "خلّص الطلب اللي معاك الأول."
                  : "شغّله عشان توصلك طلبات."
            }
          />
        </div>
      </section>

      {/* ===== التابات: متاحة / معايا ===== */}
      <div className="flex gap-1 rounded-btn border border-line bg-card p-1">
        <button
          type="button"
          onClick={() => setTab("open")}
          aria-current={tab === "open" ? "page" : undefined}
          className={
            "flex flex-1 items-center justify-center gap-1 rounded-btn px-3 py-2 text-xs font-semibold transition-colors " +
            (tab === "open" ? "bg-info-soft text-primary" : "text-muted hover:text-ink")
          }
        >
          طلبات متاحة
          {open.length > 0 && (
            <span className="rounded-full bg-warning-soft px-[6px] text-[11px] text-warning">
              {open.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setTab("mine")}
          aria-current={tab === "mine" ? "page" : undefined}
          className={
            "flex flex-1 items-center justify-center gap-1 rounded-btn px-3 py-2 text-xs font-semibold transition-colors " +
            (tab === "mine" ? "bg-info-soft text-primary" : "text-muted hover:text-ink")
          }
        >
          معايا
          {active.length > 0 && (
            <span className="rounded-full bg-info-soft px-[6px] text-[11px] text-primary">
              {active.length}
            </span>
          )}
        </button>
      </div>

      {/* ===== المحتوى ===== */}
      {loading ? (
        <section className={CARD}>
          <div className="flex items-center justify-center gap-2 p-6 text-sm text-muted">
            <Icon name="refresh" size={16} className="animate-spin" />
            بنجيب طلبات النقل...
          </div>
        </section>
      ) : error ? (
        <section className={CARD}>
          <div className="p-4">
            <div className="flex items-start gap-2 rounded-btn bg-danger-soft px-3 py-2 text-xs text-danger">
              <Icon name="alert" size={14} className="mt-[2px] shrink-0" />
              <span>{error}</span>
            </div>
            <Button variant="outline" className="mt-3 w-full" onClick={() => load()}>
              <Icon name="refresh" size={15} />
              جرّب تاني
            </Button>
          </div>
        </section>
      ) : tab === "open" ? (
        open.length === 0 ? (
          <section className={CARD}>
            <div className="p-4">
              <EmptyState
                icon="truck"
                title="مفيش طلبات نقل متاحة دلوقتي"
                hint="الطلبات بتيجي من العملاء اللي بيطلبوا عربية من نفس نوع عربيتك. حدّث القايمة بعد شوية."
                action={
                  <Button
                    variant="outline"
                    className="mt-1"
                    onClick={() => load()}
                  >
                    <Icon name="refresh" size={15} />
                    حدّث القايمة
                  </Button>
                }
              />
            </div>
          </section>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {open.map((job) => (
              <OpenJobCard
                key={job.id}
                job={job}
                {...moneyOf(job)}
                pct={commissionPct}
                busy={busyId === job.id}
                onTake={take}
              />
            ))}
          </div>
        )
      ) : active.length === 0 ? (
        <section className={CARD}>
          <div className="p-4">
            <EmptyState
              icon="box"
              title="مفيش نقل ماشي معاك"
              hint="خد طلب من «طلبات متاحة» وهيبقى هنا لحد ما تسلّم البضاعة."
              action={
                <Button variant="outline" className="mt-1" onClick={() => setTab("open")}>
                  <Icon name="truck" size={15} />
                  شوف الطلبات المتاحة
                </Button>
              }
            />
          </div>
        </section>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {active.map((job) => (
            <MyJobCard
              key={job.id}
              job={job}
              {...moneyOf(job)}
              pct={commissionPct}
              busy={busyId === job.id}
              onFinish={finish}
              onRelease={release}
            />
          ))}
        </div>
      )}

      {/* ===== اللي خلص (آخر 5) ===== */}
      {done.length > 0 && (
        <section className={CARD + " self-start"}>
          <div className="p-4">
            <h2 className="mb-1 text-lg font-semibold">اللي خلصته</h2>
            <div>
              {done
                .slice()
                .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
                .slice(0, 5)
                .map((job) => (
                  <DoneRow key={job.id} job={job} />
                ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
