/* ============================================================
   CourierApp.jsx — تطبيق المندوب (مسار)
   ------------------------------------------------------------
   النسخة دي جوّه ريبو التيم، فبتستخدم نظام التصميم بتاعه:

   - الستايل على توكنز Tailwind v4 في client/src/shared/masar-theme.css:
     bg-page · bg-card · border-line · text-ink · text-muted · bg-primary
     · bg-success-soft · rounded-card · rounded-btn · shadow-card.
   - الوضع الداكن بميكانيزم التيم: data-theme='dark' على <html>
     (والاختيار محفوظ في localStorage بمفتاح masar-theme).
   - كل نداءات السيرفر بتمر من client/src/shared/api.js، وشارة الحالة
     من StatusBadge، والخريطة من MasarMap، وإرسال الموقع من
     locationQueue (بيحفظ آخر نقطة لو النت قطع).
   - الشاشة بتفترض إن المستخدم مسجّل دخول (App.jsx بيعمل RequireRole
     لـ /courier)، ولو الجلسة خلصت بترجّعه لـ /login.

   الشاشة فيها 4 تابات: الطلبات، الخريطة، المحفظة، الحساب.
   الشاشة عمرها ما بتفضل فاضية: فيه «بيتصل بالسيرفر...» وزر إعادة محاولة.
   الملف مقسوم 6 أجزاء:
   1) الأدوات والثوابت  2) الأيقونات  3) القطع الصغيرة
   4) الشاشات الأربعة  5) الهيدر والشريط السفلي  6) الشاشة الرئيسية
   ============================================================ */

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../shared/api.js";
import StatusBadge from "../../shared/StatusBadge.jsx";
import { governorateName } from "../../shared/governorates.js";
import { fitView } from "../../shared/mapView.js";
import MasarMap from "../../shared/MasarMap.jsx";
import { sendLocation, startLocationSync } from "../../shared/locationQueue.js";
import VehicleJobsScreen from "./VehicleJobsScreen.jsx";

/* ---------- 1) الـAPI والأدوات ---------- */

/* كل نداءات السيرفر بتمر من client/src/shared/api.js بتاع التيم،
   فالتوكن والجلسة هما نفس اللي App.jsx بيستخدمهم في RequireRole. */
const TIMEOUT_MS = 25000;

/* السيرفر على Render بينام لو مفيش استخدام، فبنلف كل نداء بمهلة
   عشان الشاشة ما تعلّقش على «بيتصل بالسيرفر...» للأبد. */
function withTimeout(promise, ms = TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error("السيرفر ماردش في الوقت المتوقع");
      err.code = "TIMEOUT";
      reject(err);
    }, ms);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

/* صفّارة قصيرة من غير ملف صوت. المتصفح ممكن يمنعها قبل أول ضغطة. */
function beep() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0.15;
    osc.frequency.value = 880;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
    osc.onended = () => ctx.close();
  } catch {
    /* من غير صوت */
  }
}

/* المسافة بالخط المستقيم بين نقطتين (كم) — تقريب لكيلومتر واحد عشري */
function distanceKm(a, b) {
  if (!a || !b || a.lat == null || b.lat == null) return null;
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}

/* الوقت المتوقع: تقدير بسيط على سرعة 18 كم/س في الزحمة */
function etaMinutes(km) {
  if (km == null) return null;
  return Math.max(3, Math.round((km / 18) * 60));
}

/* كل التواريخ بتتخزن UTC وبتتعرض بتوقيت القاهرة */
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
const dayKeyFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/* «اليوم 2:41 م» / «أمس 9:15 م» / «19 ديسمبر 11:00 ص» */
function formatWhen(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";

  const key = dayKeyFmt.format(d);
  const today = dayKeyFmt.format(new Date());
  const yesterday = dayKeyFmt.format(new Date(Date.now() - 86400000));

  if (key === today) return "اليوم · " + timeFmt.format(d);
  if (key === yesterday) return "أمس · " + timeFmt.format(d);
  return dayFmt.format(d) + " · " + timeFmt.format(d);
}

/* اختصار رقم الطلب للعرض: ord-1001 ← 1001 */
function shortId(id) {
  const clean = String(id || "").replace(/^ord-/, "");
  return clean.length > 8 ? clean.slice(-6) : clean;
}

/* الكاش اللي المندوب بياخده من العميل: تمن الطلب + مصاريف التوصيل */
const collectAmount = (o) =>
  o.collectOnDelivery ?? Math.round(((o.amount || 0) + (o.deliveryFee || 0)) * 100) / 100;
const isPaid = (o) => o.paymentMethod === "CARD";
const collectText = (o) => (isPaid(o) ? "مدفوع بالفيزا" : collectAmount(o) + " ج.م");

const VEHICLE = {
  bicycle: "دراجة",
  motorcycle: "دراجة نارية",
  car: "عربية",
  quarter_truck: "ربع نقل",
  half_truck: "نص نقل",
};


/* الحالات اللي معناها «عندك طلب شغال عليه» */
const ACTIVE_STATUSES = ["ASSIGNED", "IN_DELIVERY", "DELAYED"];

/* رسالة مفهومة لكل كود خطأ بيرجعه السيرفر */
function actionErrorMessage(e) {
  const map = {
    ORDER_TAKEN: "الطلب اتاخد من مندوب تاني — بنحدّث القايمة حالًا.",
    NOT_FOUND: "الطلب اتاخد من مندوب تاني أو اتشال من القايمة — بنحدّث حالًا.",
    OFFER_EXPIRED: "وقت العرض خلص، الطلب راح لمندوب تاني.",
    ORDER_CHANGED: "الطلب اتغيّر من ناحية تانية — بنحدّث البيانات.",
    INVALID_TRANSITION: "الحالة اتغيرت، مش ينفع نعمل الخطوة دي دلوقتي.",
    CASH_LIMIT_REACHED: "وصلت لحد الكاش المسموح بيه — لازم تسوية قبل ما تقبل طلبات جديدة.",
    COURIER_UNAVAILABLE: "خليك «متاح للتوصيل» الأول عشان تقدر تقبل.",
    COURIER_ON_VEHICLE_JOB: "معاك طلب نقل بضاعة شغال — خلّصه الأول وبعدها تقدر تاخد طلب توصيل.",
    OTHER_GOVERNORATE: "الطلب ده في محافظة تانية.",
    UNAUTHORIZED: "الجلسة خلصت — بنسجّل الدخول تاني.",
    TIMEOUT: "السيرفر ماردش — جرّب تاني.",
  };
  if (e.status === 401) return "الجلسة خلصت — سجّل دخول تاني.";
  return map[e.code] || e.message || "حصلت مشكلة، جرّب تاني.";
}

/* شكل الكارت في نظام مسار */
const CARD =
  "flex flex-col rounded-card border border-line bg-card shadow-card";

/* ---------- 2) الأيقونات ---------- */

const icons = {
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  check: <path d="M20 6 9 17l-5-5" />,
  x: <path d="M18 6 6 18M6 6l12 12" />,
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
  phone: (
    <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
  ),
  camera: (
    <>
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </>
  ),
  chevronLeft: <path d="M15 18l-6-6 6-6" />,
  orders: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  map: (
    <>
      <path d="M1 6l7-3 8 3 7-3v15l-7 3-8-3-7 3z" />
      <path d="M8 3v15M16 6v15" />
    </>
  ),
  wallet: (
    <>
      <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
      <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
      <path d="M18 12a2 2 0 0 0 0 4h4v-4z" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
    </>
  ),
  star: (
    <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z" />
  ),
  bell: (
    <>
      <path d="M18 8a6 6 0 1 0-12 0c0 6-3 7-3 7h18s-3-1-3-7" />
      <path d="M13.7 21a2 2 0 0 1-3.4 0" />
    </>
  ),
  bike: (
    <>
      <circle cx="5.5" cy="17.5" r="3.5" />
      <circle cx="18.5" cy="17.5" r="3.5" />
      <path d="M15 17.5 10 8h3l3 9.5M6 8h4M9 8l2 5" />
    </>
  ),
  truck: (
    <>
      <path d="M3 7h10v9H3z" />
      <path d="M13 11h3.5L20 14v2h-7" />
      <circle cx="7" cy="18.5" r="1.8" />
      <circle cx="17" cy="18.5" r="1.8" />
    </>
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
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  moon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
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

/* ---------- 3) القطع الصغيرة ---------- */

/* شارة صغيرة (حالة/أولوية) */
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

/* مفتاح تشغيل/إيقاف */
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
        {hint && (
          <span className="mt-[1px] block text-xs text-muted">{hint}</span>
        )}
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

/* تاب واحد في الشريط السفلي */
function Tab({ icon, label, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={
        "flex flex-1 flex-col items-center justify-center gap-1 rounded-btn px-1 py-1.5 text-xs transition-colors lg:flex-none lg:flex-row lg:px-3 lg:py-2.5 lg:text-xs " +
        (active
          ? "bg-info-soft font-semibold text-primary lg:bg-transparent"
          : "text-muted hover:text-ink")
      }
    >
      <Icon name={icon} size={20} />
      <span>{label}</span>
    </button>
  );
}

/* نقطة واحدة: موقعك أو عنوان التسليم */
function Point({ kind, label, value, showLine = false }) {
  const isCourier = kind === "courier";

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
          (isCourier
            ? "bg-info-soft text-info"
            : "bg-success-soft text-success")
        }
      >
        <Icon name={isCourier ? "map" : "pin"} size={13} />
      </span>

      <div className="min-w-0">
        <div className="text-xs text-muted">{label}</div>
        <div className="text-[13px] font-semibold">{value}</div>
      </div>
    </div>
  );
}

/* لوحة الخريطة: MasarMap بتاعة التيم (Leaflet + CARTO) —
   بتعرض موقعك وموقع الطلب، وبتتقلب داكنة لوحدها مع data-theme. */
function RouteMap({ order, courier, large = false }) {
  const markers = [];

  if (courier?.location?.lat != null) {
    markers.push({
      id: "courier",
      lat: courier.location.lat,
      lng: courier.location.lng,
      kind: "moving",
      label: "موقعك",
    });
  }

  if (order?.pickup?.location?.lat != null && order.status !== "IN_DELIVERY") {
    markers.push({
      id: "pickup",
      lat: order.pickup.location.lat,
      lng: order.pickup.location.lng,
      kind: "available",
      label: "الاستلام: " + order.pickup.name,
    });
  }

  if (order?.location?.lat != null) {
    markers.push({
      id: "order",
      lat: order.location.lat,
      lng: order.location.lng,
      kind: "place",
      label: order.address,
    });
  }

  return <MasarMap key={order?.id} markers={markers} {...fitView(markers)} height={large ? "max(300px, min(60vh, 42vw))" : 180} />;
}

/* زرار بعرض كامل — الشكل بيتغير من variant */
function Button({
  variant = "primary",
  onClick,
  disabled = false,
  children,
  className = "",
  type = "button",
}) {
  const variants = {
    primary:
      "bg-primary text-white hover:bg-primary-hover border border-transparent",
    success:
      "bg-success text-white hover:opacity-90 border border-transparent",
    danger:
      "bg-danger text-white hover:opacity-90 border border-transparent",
    outline:
      "bg-card text-ink border border-line hover:bg-page",
    dangerOutline:
      "bg-card text-danger border border-danger/40 hover:bg-danger-soft",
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

/* حالة فاضية: مفيش طلبات / مفيش طلب شغال */
function EmptyState({ icon = "orders", title, hint, action }) {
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

/* ---------- 4) الشاشات الأربعة ---------- */

/* ----- 4.1) شاشة الطلبات -----
   تلات كروت: الطلبات المتاحة (GET /orders?scope=available)،
   تفاصيل الطلب المختار (قبول PATCH /assign أو رفض محلي)،
   والطلب الحالي (تغيير الحالة PATCH /status). */
/* صندوق الإرجاع: السبب إجباري لأن السيرفر بيرفض RETURNED من غير note */
function ReturnBox({ order, onSubmit, busy }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 flex w-full items-center justify-center gap-1 rounded-btn border border-danger/40 px-[14px] py-[9px] text-xs font-semibold text-danger transition-colors hover:bg-danger-soft"
      >
        <Icon name="x" size={14} />
        رجّع الطلب للتاجر
      </button>
    );
  }

  return (
    <div className="mt-2 rounded-btn border border-danger/40 bg-danger-soft p-3">
      <label
        htmlFor={"return-note-" + order.id}
        className="text-xs font-semibold text-danger"
      >
        سبب الإرجاع (إجباري)
      </label>

      <textarea
        id={"return-note-" + order.id}
        rows={2}
        value={note}
        onChange={(e) => {
          setNote(e.target.value);
          setError("");
        }}
        placeholder="مثال: العميل مش موجود والعنوان غلط"
        className="mt-1 w-full rounded-btn border border-line bg-card px-3 py-2 text-sm text-ink outline-none transition-shadow focus:border-danger focus:ring-[3px] focus:ring-danger-soft"
      />

      {error && (
        <div className="mt-1 text-xs font-semibold text-danger">{error}</div>
      )}

      <div className="mt-2 flex items-center gap-2">
        <Button
          variant="danger"
          className="flex-1"
          disabled={busy}
          onClick={() => {
            if (note.trim().length < 5) {
              setError("اكتب سبب واضح للإرجاع (5 حروف على الأقل).");
              return;
            }
            onSubmit(note.trim());
            setOpen(false);
            setNote("");
          }}
        >
          <Icon name="check" size={14} />
          {busy ? "بيتحدث..." : "تأكيد الإرجاع"}
        </Button>

        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setNote("");
            setError("");
          }}
          className="rounded-btn border border-line px-[14px] py-[9px] text-xs font-semibold text-muted transition-colors hover:bg-page"
        >
          إلغاء
        </button>
      </div>
    </div>
  );
}

function OrdersScreen({
  available,
  selected,
  onSelect,
  onAccept,
  onReject,
  activeOrder,
  onConfirm,
  onRelease,
  onDelay,
  onStartDelivery,
  onDeliver,
  onReturn,
  busyId,
  secondsLeft,
  hasDeadline,
  needsCode,
  otp,
  setOtp,
  courier,
  onRefresh,
  refreshing,
  onGoMap,
}) {
  const km = selected ? distanceKm(courier?.location, selected.location) : null;

  return (
    <div className="grid grow content-start gap-4 md:grid-cols-2 lg:grid-cols-3">
      {/* ===== الطلب الحالي ===== */}
      <section className={CARD + " self-start md:order-2 lg:order-3"}>
        <div className="flex grow flex-col p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">الطلب الحالي</h2>
            {activeOrder && (
              <StatusBadge status={activeOrder.status} />
            )}
          </div>

          {!activeOrder ? (
            <EmptyState
              icon="check"
              title="مفيش طلب شغال عليه"
              hint="اقبل طلب من «الطلبات المتاحة» وهيظهر هنا لحد ما تسلّمه."
            />
          ) : (
            <div className="flex grow flex-col">
              <div className="text-[15px] font-bold">{activeOrder.customerName}</div>
              <div className="mt-[2px] text-xs text-muted">
                {activeOrder.address}
              </div>

              <div className="mt-2 flex items-center justify-between gap-2 rounded-btn bg-warning-soft px-[10px] py-[9px] text-navy">
                <span className="flex items-center gap-1 text-xs font-medium">
                  <Icon name="cash" size={15} />
                  المطلوب تحصيله
                </span>
                <span className="text-sm font-bold">{collectText(activeOrder)}</span>
              </div>

              <div className="mt-1 text-xs text-muted">
                الطلب {activeOrder.amount} + التوصيل {activeOrder.deliveryFee || 0} ج.م
              </div>

              {activeOrder.pickup && activeOrder.status === "ASSIGNED" && (
                <div className="mt-2 rounded-btn bg-info-soft px-3 py-2 text-xs text-navy">
                  استلم من: <b>{activeOrder.pickup.name}</b>
                  {activeOrder.pickup.address ? " — " + activeOrder.pickup.address : ""}
                </div>
              )}

              {activeOrder.customerPhone && (
                <a
                  href={"tel:" + activeOrder.customerPhone}
                  className="mt-2 flex items-center justify-center gap-1 rounded-btn border border-primary px-[14px] py-[7px] text-xs font-semibold text-primary transition-colors hover:bg-primary-hover hover:text-white"
                >
                  <Icon name="phone" size={14} />
                  <span dir="ltr">{activeOrder.customerPhone}</span>
                </a>
              )}

              {activeOrder.notes && (
                <div className="mt-2 rounded-btn bg-page px-3 py-2 text-xs text-muted">
                  ملاحظة: {activeOrder.notes}
                </div>
              )}

              <div className="mt-auto pt-4">
                {hasDeadline && (
                  <div className="mb-2 rounded-btn bg-warning-soft p-3 text-navy">
                    <div className="mb-2 text-xs font-semibold" role="timer">
                      الطلب اتبعتلك تلقائي — أكّده خلال {secondsLeft} ثانية وإلا هيروح لمندوب تاني.
                    </div>
                    <Button
                      variant="success"
                      className="w-full"
                      onClick={() => onConfirm(activeOrder)}
                      disabled={busyId === activeOrder.id}
                    >
                      <Icon name="check" size={15} />
                      {busyId === activeOrder.id ? "بيتأكد..." : "أكّد استلام الطلب"}
                    </Button>
                  </div>
                )}

                {activeOrder.status === "ASSIGNED" && !hasDeadline && (
                  <Button
                    variant="primary"
                    className="w-full"
                    onClick={() => onStartDelivery(activeOrder)}
                    disabled={busyId === activeOrder.id}
                  >
                    <Icon name="map" size={15} />
                    {busyId === activeOrder.id ? "بيتحدث..." : "ابدأ التوصيل"}
                  </Button>
                )}

                {activeOrder.status !== "ASSIGNED" && (
                  <div className="flex flex-col gap-2">
                    {/* كود التسليم: بيظهر بس لو الطلب بيطلبه */}
                    {needsCode && (
                      <input
                        className="h-10 w-full rounded-btn border border-line bg-page px-3 py-1.5 text-sm outline-none transition-shadow focus:border-primary focus:ring-[3px] focus:ring-info-soft"
                        type="text"
                        inputMode="numeric"
                        placeholder="كود التسليم (4 أرقام)"
                        aria-label="كود التسليم"
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                        maxLength={4}
                      />
                    )}

                    <Button
                      variant="success"
                      className="w-full"
                      onClick={() => onDeliver(activeOrder)}
                      disabled={
                        busyId === activeOrder.id ||
                        (needsCode && otp.length < 4)
                      }
                    >
                      <Icon name="check" size={15} />
                      {busyId === activeOrder.id ? "بيتحدث..." : "تم التسليم"}
                    </Button>
                  </div>
                )}

                {activeOrder.status === "ASSIGNED" && (
                  <button
                    type="button"
                    className="mt-2 w-full py-2 text-xs font-semibold text-muted underline"
                    disabled={busyId === activeOrder.id}
                    onClick={() => onRelease(activeOrder)}
                  >
                    مش هقدر أوصّله — رجّعه للقايمة
                  </button>
                )}

                {activeOrder.status === "IN_DELIVERY" && (
                  <Button
                    variant="outline"
                    className="mt-2 w-full"
                    onClick={() => onDelay(activeOrder)}
                    disabled={busyId === activeOrder.id}
                  >
                    <Icon name="clock" size={14} />
                    هتأخر على العميل
                  </Button>
                )}

                {/* الإرجاع متاح بعد الاستلام بس (IN_DELIVERY / DELAYED) */}
                {["IN_DELIVERY", "DELAYED"].includes(activeOrder.status) && (
                  <ReturnBox
                    order={activeOrder}
                    busy={busyId === activeOrder.id}
                    onSubmit={(note) => onReturn(activeOrder, note)}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ===== الطلبات المتاحة ===== */}
      <section className={CARD + " self-start md:order-1"}>
        <div className="flex grow flex-col p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              الطلبات المتاحة
              <Chip tone="info">{available.length}</Chip>
            </h2>

            <button
              type="button"
              onClick={onRefresh}
              aria-label="تحديث الطلبات"
              className="flex h-7 w-7 items-center justify-center rounded-btn border border-line text-muted transition-colors hover:bg-page"
            >
              <Icon
                name="refresh"
                size={14}
                className={refreshing ? "animate-spin" : ""}
              />
            </button>
          </div>

          {available.length === 0 ? (
            <EmptyState
              icon="orders"
              title="مفيش طلبات متاحة دلوقتي"
              hint="أول ما تاجر يطلب، الطلب بيظهر هنا على طول — جرّب تحديث."
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {available.map((o) => {
                const rowKm = distanceKm(courier?.location, o.location);
                const isSel = selected?.id === o.id;

                return (
                  <li key={o.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(o.id)}
                      className={
                        "flex w-full items-center gap-2 rounded-btn border px-2.5 py-2 text-start transition-colors " +
                        (isSel
                          ? "border-primary bg-info-soft text-navy"
                          : "border-line bg-card hover:bg-page")
                      }
                    >
                      <span className="min-w-0 grow">
                        <span className="flex items-center gap-1">
                          <span className="truncate text-[13px] font-semibold">
                            {o.customerName}
                          </span>
                          {o.priority && <Chip tone="warning">أولوية</Chip>}
                        </span>
                        <span
                          className={
                            "mt-[1px] block truncate text-xs " +
                            (isSel ? "text-navy/70" : "text-muted")
                          }
                        >
                          {o.address}
                        </span>
                      </span>

                      <span className="shrink-0 text-end">
                        <span className="block text-[13px] font-bold">{collectText(o)}</span>
                        <span className={"block text-xs " + (isSel ? "text-navy/70" : "text-muted")}>
                          {rowKm == null ? "—" : rowKm + " كم"}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* ===== تفاصيل الطلب المختار ===== */}
      <section className={CARD + " md:order-3 md:col-span-2 lg:order-2 lg:col-span-1"}>
        <div className="flex grow flex-col p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">تفاصيل الطلب</h2>
            {selected && <Chip tone="info">#{shortId(selected.id)}</Chip>}
          </div>

          {!selected ? (
            <EmptyState
              icon="pin"
              title="اختار طلب من القايمة"
              hint="هنا بتشوف عنوان التسليم والمسافة والمبلغ قبل ما تقبل."
            />
          ) : (
            <div className="flex grow flex-col">
              <Point
                kind="courier"
                label="موقعك الحالي"
                value={governorateName(courier?.governorate)}
                showLine
              />
              {selected.pickup && (
                <Point
                  kind="courier"
                  label={"الاستلام من " + selected.pickup.name}
                  value={selected.pickup.address || "—"}
                  showLine
                />
              )}
              <Point kind="dropoff" label="عنوان التسليم" value={selected.address} />

              <div className="mt-2 grid grid-cols-2 gap-2">
                <div className="rounded-btn border border-line bg-page px-3 py-2">
                  <div className="flex items-center gap-1 text-xs text-muted">
                    <Icon name="pin" size={12} />
                    المسافة
                  </div>
                  <div className="mt-[2px] text-[15px] font-bold">
                    {km == null ? "—" : km + " كم"}
                  </div>
                </div>
                <div className="rounded-btn border border-line bg-page px-3 py-2">
                  <div className="flex items-center gap-1 text-xs text-muted">
                    <Icon name="clock" size={12} />
                    الوقت المتوقع
                  </div>
                  <div className="mt-[2px] text-[15px] font-bold">
                    {km == null ? "—" : etaMinutes(km) + " دقيقة"}
                  </div>
                </div>
              </div>

              <div className="mt-2 flex items-center justify-between gap-2 rounded-btn bg-warning-soft px-[10px] py-[9px] text-navy">
                <span className="flex items-center gap-1 text-xs font-medium">
                  <Icon name="cash" size={15} />
                  المطلوب تحصيله
                </span>
                <span className="inline-flex items-baseline gap-[5px] text-sm font-bold">
                  <span>{collectText(selected)}</span>
                  <small className="text-xs font-medium [unicode-bidi:isolate]">
                    نقدًا (COD)
                  </small>
                </span>
              </div>

              {selected.notes && (
                <div className="mt-2 rounded-btn bg-page px-3 py-2 text-xs text-muted">
                  ملاحظة العميل: {selected.notes}
                </div>
              )}

              <div className="mt-2">
                <RouteMap order={selected} courier={courier} />
              </div>

              <div className="mt-auto flex gap-2 pt-4">
                <Button
                  variant="success"
                  className="flex-1"
                  onClick={() => onAccept(selected)}
                  disabled={busyId === selected.id}
                >
                  <Icon name="check" size={15} />
                  {busyId === selected.id ? "بيتنفذ..." : "قبول"}
                </Button>
                <Button
                  variant="dangerOutline"
                  className="flex-1"
                  onClick={() => onReject(selected)}
                >
                  <Icon name="x" size={15} />
                  رفض
                </Button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* زرار سريع للخريطة على الموبايل */}
      {activeOrder && (
        <div className="md:hidden">
          <Button variant="outline" className="w-full" onClick={onGoMap}>
            <Icon name="map" size={15} />
            افتح خريطة المسار
          </Button>
        </div>
      )}
    </div>
  );
}

/* ----- 4.2) شاشة الخريطة -----
   خريطة المسافة بين موقعك والعميل + الأزرار اللي بتغيّر حالة الطلب:
   ASSIGNED ← ابدأ التوصيل، IN_DELIVERY ← تم التسليم. */
function MapScreen({ needsCode, hasDeadline, activeOrder, courier, onStartDelivery, onDeliver, onReturn, busyId, onGoOrders }) {
  const km = activeOrder ? distanceKm(courier?.location, activeOrder.location) : null;

  /* رقم الخطوة الحالية: 0 استلام، 1 في الطريق، 2 تسليم */
  const currentStep = !activeOrder
    ? 0
    : activeOrder.status === "ASSIGNED"
      ? 0
      : activeOrder.status === "DELIVERED"
        ? 2
        : 1;

  const steps = [
    { label: "استلام الطلب من التاجر", hint: "لسه ما استلمتش" },
    { label: "في الطريق للعميل", hint: "بعد ما تدوس «ابدأ التوصيل»" },
    { label: "تسليم الطلب", hint: "تأكيد التسليم من هنا" },
  ];

  if (!activeOrder) {
    return (
      <div className="grid grow content-start gap-4">
        <section className={CARD}>
          <div className="p-4">
            <h2 className="mb-2 text-lg font-semibold">خريطة المسار</h2>
            <EmptyState
              icon="map"
              title="مفيش مسار شغال دلوقتي"
              hint="اقبل طلب الأول، وبعدها هنا بتشوف المسافة والوقت وتبدأ التوصيل."
              action={
                <Button variant="primary" onClick={onGoOrders} className="mt-1">
                  <Icon name="orders" size={15} />
                  روح للطلبات المتاحة
                </Button>
              }
            />
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="grid grow content-start gap-4 md:grid-cols-3">
      {/* ----- الخريطة والمسافة ----- */}
      <section className={CARD + " md:col-span-2"}>
        <div className="flex grow flex-col p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">خريطة المسار</h2>
            <StatusBadge status={activeOrder.status} />
          </div>

          <RouteMap order={activeOrder} courier={courier} large />

          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-btn border border-line bg-page px-3 py-2">
              <div className="flex items-center gap-1 text-xs text-muted">
                <Icon name="pin" size={12} />
                المسافة
              </div>
              <div className="mt-[2px] text-[15px] font-bold">
                {km == null ? "—" : km + " كم"}
              </div>
            </div>
            <div className="rounded-btn border border-line bg-page px-3 py-2">
              <div className="flex items-center gap-1 text-xs text-muted">
                <Icon name="clock" size={12} />
                الوقت المتوقع
              </div>
              <div className="mt-[2px] text-[15px] font-bold">
                {km == null ? "—" : etaMinutes(km) + " دقيقة"}
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            {hasDeadline && (
              <Button variant="success" className="flex-1" onClick={onGoOrders}>
                أكّد الطلب الأول
              </Button>
            )}
            {activeOrder.status === "ASSIGNED" && !hasDeadline && (
              <Button
                variant="primary"
                className="flex-1"
                onClick={() => onStartDelivery(activeOrder)}
                disabled={busyId === activeOrder.id}
              >
                <Icon name="map" size={15} />
                {busyId === activeOrder.id ? "بيتحدث..." : "ابدأ التوصيل"}
              </Button>
            )}

            {activeOrder.status !== "ASSIGNED" && (
              <Button
                variant="success"
                className="flex-1"
                onClick={() => (needsCode ? onGoOrders() : onDeliver(activeOrder))}
                disabled={busyId === activeOrder.id}
              >
                <Icon name="check" size={15} />
                {busyId === activeOrder.id ? "بيتحدث..." : needsCode ? "اكتب كود التسليم" : "تم التسليم"}
              </Button>
            )}
          </div>

          {["IN_DELIVERY", "DELAYED"].includes(activeOrder.status) && (
            <ReturnBox
              order={activeOrder}
              busy={busyId === activeOrder.id}
              onSubmit={(note) => onReturn(activeOrder, note)}
            />
          )}
        </div>
      </section>

      {/* ----- الخطوات + العناوين ----- */}
      <section className={CARD + " self-start"}>
        <div className="flex grow flex-col p-4">
          <h2 className="mb-3 text-lg font-semibold">خطوات التوصيل</h2>

          <ol className="mb-4 flex flex-col gap-0">
            {steps.map((step, index) => {
              const done = index < currentStep;
              const current = index === currentStep;

              return (
                <li key={step.label} className="relative flex gap-2 pb-3 last:pb-0">
                  {index < steps.length - 1 && (
                    <span
                      aria-hidden="true"
                      className={
                        "absolute start-[11px] top-[26px] h-[calc(100%-28px)] w-0 border-s-2 " +
                        (done
                          ? "border-solid border-success"
                          : "border-dashed border-line")
                      }
                    />
                  )}

                  <span
                    className={
                      "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold " +
                      (done
                        ? "bg-success text-white"
                        : current
                          ? "bg-info-soft text-info ring-2 ring-info"
                          : "bg-page text-muted")
                    }
                  >
                    {done ? <Icon name="check" size={12} /> : index + 1}
                  </span>

                  <div>
                    <div
                      className={
                        "text-[13px] " + (current ? "font-bold" : "font-semibold")
                      }
                    >
                      {step.label}
                    </div>
                    <div className="text-xs text-muted">{step.hint}</div>
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="mt-auto border-t border-line pt-3">
            <Point
              kind="courier"
              label="موقعك الحالي"
              value={governorateName(courier?.governorate)}
              showLine
            />
            <Point kind="dropoff" label="عنوان التسليم" value={activeOrder.address} />
          </div>
        </div>
      </section>
    </div>
  );
}

/* ----- 4.3) شاشة المحفظة -----
   الكاش اللي معاك وحدّه الأقصى + عدد الطلبات + أرصدة الرسوم
   من /couriers/me، وقايمة آخر 5 طلبات من /orders?scope=mine. */
function WalletScreen({ courier, mine, onRefresh, refreshing }) {
  const cash = courier?.cashOnHand ?? 0;
  const maxCash = courier?.maxCashOnHand ?? 0;
  const delivered = mine.filter((o) => o.status === "DELIVERED").length;
  const cashPercent = maxCash ? Math.min(100, Math.round((cash / maxCash) * 100)) : 0;

  /* آخر 5 طلبات اتغيّرت حالتها */
  const recent = [...mine]
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .slice(0, 5);

  return (
    <div className="grid grow content-start gap-4 md:grid-cols-3">
      {/* ----- الكاش ----- */}
      <section className={CARD + " md:col-span-2"}>
        <div className="flex grow flex-col p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-muted">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
                <Icon name="cash" size={14} />
              </span>
              العهدة النقدية
            </div>

            <button
              type="button"
              onClick={onRefresh}
              aria-label="تحديث المحفظة"
              className="flex h-7 w-7 items-center justify-center rounded-btn border border-line text-muted transition-colors hover:bg-page"
            >
              <Icon name="refresh" size={14} className={refreshing ? "animate-spin" : ""} />
            </button>
          </div>

          <div className="text-xs text-muted">
            الكاش اللي حصّلته من العملاء ولسه معاك — بيتسلّم في التسوية.
          </div>

          <div className="mt-2 flex items-baseline gap-1">
            <span className="masar-kpi font-extrabold">{cash}</span>
            <span className="text-sm font-semibold text-muted">ج.م</span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
            <span>
              <b className="font-bold text-ink">{delivered}</b> طلب منجز
            </span>
            <span>
              إجمالي طلباتك: <b className="font-bold text-ink">{mine.length}</b>
            </span>
          </div>

          <div className="mt-auto pt-4">
            <div className="mb-1 flex items-center justify-between text-xs text-muted">
              <span>حد الكاش المسموح</span>
              <span>
                <span>{cash}</span> / <span>{maxCash}</span> ج.م
              </span>
            </div>
            <div
              className="h-[6px] overflow-hidden rounded-full bg-line"
              role="progressbar"
              aria-label="الكاش بالنسبة للحد الأقصى"
              aria-valuenow={cashPercent}
              aria-valuemin="0"
              aria-valuemax="100"
            >
              <div
                className={"h-full " + (cashPercent > 80 ? "bg-danger" : "bg-success")}
                style={{ width: cashPercent + "%" }}
              />
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-muted">
                فاضل قبل الحد:{" "}
                <b className="font-bold text-ink">
                  {Math.max(0, maxCash - cash)}
                </b>{" "}
                ج.م
              </span>

              {cash >= maxCash && maxCash > 0 ? (
                <span className="font-semibold text-danger">
                  وصلت للحد — لازم تسوية قبل ما تقبل طلبات جديدة.
                </span>
              ) : cashPercent >= 80 ? (
                <span className="font-semibold text-warning">
                  قربت من الحد — اعمل تسوية قريب.
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* ----- أرصدة الرسوم ----- */}
      <section className={CARD}>
        <div className="flex grow flex-col p-4">
          <div className="flex items-center gap-2 text-xs text-muted">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-info-soft text-info">
              <Icon name="wallet" size={14} />
            </span>
            أرصدة رسوم مجانية
          </div>

          <div className="mt-2 flex items-baseline gap-1">
            <span className="masar-kpi font-extrabold">{courier?.feeCredits ?? 0}</span>
            <span className="text-sm font-semibold text-muted">طلب</span>
          </div>

          <div className="mt-1 text-xs text-muted">
            {courier?.feeCredits
              ? `أول ${courier.feeCredits} طلب جايين من غير رسوم منصة.`
              : "مفيش رصيد دلوقتي — بيزيد 3 لما طلب يرجع للتاجر."}
          </div>
        </div>
      </section>

      {/* ----- آخر 5 طلبات ----- */}
      <section className={CARD + " md:col-span-3"}>
        <div className="flex grow flex-col p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">آخر 5 طلبات</h2>
            <Chip tone="muted">من سجلّك</Chip>
          </div>

          {/* صف عناوين الأعمدة — من 768 وطالع */}
          <div className="hidden items-center gap-3 border-b border-line pb-2 text-xs text-muted md:flex">
            <span className="h-8 w-8 shrink-0" aria-hidden="true" />
            <span className="grow">الطلب</span>
            <span className="w-28 text-center">الحالة</span>
            <span className="w-24 text-end">المبلغ</span>
          </div>

          {recent.length === 0 ? (
            <EmptyState icon="orders" title="لسه مفيش طلبات في سجلّك" />
          ) : (
            <ul className="flex flex-col">
              {recent.map((o) => {
                const ok = o.status === "DELIVERED";

                return (
                  <li
                    key={o.id}
                    className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0 last:pb-0"
                  >
                    <span
                      className={
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full " +
                        (ok
                          ? "bg-success-soft text-success"
                          : ACTIVE_STATUSES.includes(o.status)
                            ? "bg-info-soft text-info"
                            : "bg-danger-soft text-danger")
                      }
                    >
                      <Icon name={ok ? "cash" : ACTIVE_STATUSES.includes(o.status) ? "clock" : "alert"} size={15} />
                    </span>

                    <div className="min-w-0 grow">
                      <div className="truncate text-[13px] font-semibold">
                        {o.customerName} · <span dir="ltr">#{shortId(o.id)}</span>
                      </div>
                      <div className="truncate text-xs text-muted">
                        {formatWhen(o.updatedAt)} · {o.address}
                      </div>
                    </div>

                    <span className="hidden w-28 justify-center md:flex">
                      <StatusBadge status={o.status} />
                    </span>

                    <span className="shrink-0 text-[13px] font-bold md:w-24 md:text-end">
                      {ok ? (
                        <>
                          {collectAmount(o)} <span className="font-semibold">ج.م</span>
                        </>
                      ) : (
                        <span className="font-semibold text-muted">{o.status === "RETURNED" ? "مرتجع" : o.status === "CANCELLED" ? "ملغي" : "لسه"}</span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

/* ----- 4.4) شاشة الحساب -----
   من /couriers/me: الاسم، الرقم، المركبة، التقييم، الحالة.
   مفتاح «متاح للتوصيل» بيبعت PATCH /couriers/me/status. */
function AccountScreen({
  courier,
  onToggleStatus,
  statusBusy,
  notifications,
  onToggleNotifications,
  geo,
  onRetryLocation,
}) {
  const initial = courier?.name?.trim()?.[0] || "م";

  /* حالة إرسال الموقع كل 30 ثانية */
  const GEO_INFO = {
    ok: {
      label: "شغال",
      tone: "success",
      hint: "بنبعت موقعك للسيرفر كل 30 ثانية عشان الطلبات القريبة توصلك.",
    },
    waiting: {
      label: "بنحدد موقعك",
      tone: "warning",
      hint: "مستنيين المتصفح يرجّع إحداثيات موقعك أول مرة.",
    },
    retry: {
      label: "بنعيد المحاولة",
      tone: "warning",
      hint: "النت قطع أو السيرفر مردش — بنعيد كل 30 ثانية وأول ما النت يرجع.",
    },
    denied: {
      label: "مقفول",
      tone: "danger",
      hint: "إنت رافض إذن الموقع. لازم تسمح بالموقع من إعدادات المتصفح (أيقونة القفل جنب العنوان) وبعدين تدوس «جرّب تاني» — من غير الموقع الطلبات اللي بتتوزّع تلقائي مش هتوصلك.",
    },
    unsupported: {
      label: "مش مدعوم",
      tone: "danger",
      hint: "المتصفح ده مش بيدعم تحديد الموقع، فمش هينفع نبعت موقعك.",
    },
  };
  const geoInfo = GEO_INFO[geo?.state] || GEO_INFO.waiting;
  const isAvailable = courier?.status === "AVAILABLE";
  const isBusy = courier?.status === "BUSY";

  return (
    <div className="grid grow content-start gap-4 md:grid-cols-3">
      {/* ----- البروفايل + المركبة ----- */}
      <section className={CARD + " md:col-span-2"}>
        <div className="flex grow flex-col p-4 lg:flex-row lg:items-start lg:gap-5">
          <div className="flex items-center gap-3 lg:w-1/2">
            <span
              aria-hidden="true"
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-navy text-2xl font-extrabold text-white"
            >
              {initial}
            </span>

            <div className="min-w-0">
              <h2 className="text-lg font-bold">{courier?.name || "—"}</h2>
              <div className="mt-[2px] flex items-center gap-1 text-xs text-muted">
                <Icon name="phone" size={13} />
                <span dir="ltr">{courier?.phone || "—"}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <Chip tone="warning">
                  <Icon name="star" size={11} />
                  <span>{courier?.ratingAvg ?? "—"}</span>
                  <span className="font-normal">({courier?.ratingCount ?? 0} تقييم)</span>
                </Chip>
                <Chip tone={isAvailable ? "success" : "muted"}>
                  {isAvailable ? "متاح" : isBusy ? "مشغول" : "غير متاح"}
                </Chip>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-btn border border-line bg-page p-3 lg:mt-0 lg:w-1/2">
            <div className="mb-2 flex items-center gap-1 text-xs font-semibold">
              <Icon name="bike" size={15} />
              بيانات المركبة
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-[13px]">
                <span className="text-muted">المركبة</span>
                <span className="font-semibold">
                  {VEHICLE[courier?.vehicleType] || courier?.vehicleType || "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[13px]">
                <span className="text-muted">المحافظة</span>
                <span className="font-semibold">
                  {governorateName(courier?.governorate)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[13px]">
                <span className="text-muted">حد الكاش</span>
                <span className="font-semibold">
                  <span>{courier?.maxCashOnHand ?? 0}</span> ج.م
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ----- المفاتيح ----- */}
      <section className={CARD + " self-start"}>
        <div className="flex grow flex-col gap-2 p-4">
          <h2 className="mb-1 text-lg font-semibold">إعدادات سريعة</h2>

          <Switch
            checked={isAvailable}
            onChange={onToggleStatus}
            label="متاح للتوصيل"
            hint={
              statusBusy
                ? "بيتحدث..."
                : isBusy
                  ? "عندك طلب شغال — مش ينفع تغيّرها دلوقتي"
                  : isAvailable
                    ? "بتستقبل طلبات دلوقتي"
                    : "مش بتستقبل طلبات"
            }
            disabled={statusBusy || isBusy}
          />

          <Switch
            checked={notifications}
            onChange={onToggleNotifications}
            label="الإشعارات"
            hint={notifications ? "تنبيه صوتي لكل طلب جديد" : "الطلبات بتيجي من غير صوت"}
          />
        </div>
      </section>

      {/* ----- مشاركة الموقع (PATCH /couriers/me/location كل 30 ثانية) ----- */}
      <section className={CARD + " self-start md:col-span-3"}>
        <div className="flex grow flex-col p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-info-soft text-info">
                <Icon name="pin" size={14} />
              </span>
              مشاركة الموقع
            </div>
            <Chip tone={geoInfo.tone}>{geoInfo.label}</Chip>
          </div>

          <p className="mt-2 text-xs text-muted">{geoInfo.hint}</p>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
            <span>
              آخر إرسال:{" "}
              <b className="font-bold text-ink">
                {geo?.lastSent ? formatWhen(new Date(geo.lastSent).toISOString()) : "لسه"}
              </b>
            </span>

            {(geo?.state === "denied" || geo?.state === "retry") && (
              <button
                type="button"
                onClick={onRetryLocation}
                className="rounded-btn border border-line px-[12px] py-[6px] text-xs font-semibold text-primary transition-colors hover:bg-page"
              >
                جرّب تاني
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

/* ---------- 5) الهيدر والشريط السفلي ---------- */

function Header({ courier, onToggleStatus, statusBusy, onRefresh, refreshing, dark, onToggleTheme }) {
  const isAvailable = courier?.status === "AVAILABLE";
  const isBusy = courier?.status === "BUSY";

  return (
    <header className="sticky top-0 z-20 w-full rounded-card bg-navy text-white">
      <div className="flex items-center justify-between gap-2 px-3 py-2 md:px-6">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            aria-label="تحديث البيانات"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.18] text-white/[0.75] transition-colors hover:text-white"
          >
            <Icon name="refresh" size={13} className={refreshing ? "animate-spin" : ""} />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={dark ? "الوضع الفاتح" : "الوضع الداكن"}
            aria-pressed={dark}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.18] text-white/[0.75] transition-colors hover:text-white"
          >
            <Icon name={dark ? "sun" : "moon"} size={14} />
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleStatus}
          disabled={statusBusy || isBusy}
          className={
            "flex items-center gap-2 rounded-full border border-white/[0.18] bg-white/[0.08] px-[9px] py-[5px] text-xs font-medium transition-colors disabled:opacity-70 " +
            (isAvailable ? "text-white" : "text-white/[0.75]")
          }
        >
          <span
            className={
              "h-[7px] w-[7px] rounded-full " +
              (isAvailable ? "bg-success" : "bg-muted")
            }
          />
          <span>
            {statusBusy
              ? "بيتحدث..."
              : isAvailable
                ? "متاح للتوصيل"
                : isBusy
                  ? "مشغول"
                  : "غير متاح"}
          </span>
          <span
            className={
              "relative h-[17px] w-[30px] shrink-0 rounded-full transition-colors " +
              (isAvailable ? "bg-success" : "bg-white/[0.28]")
            }
          >
            <span
              className={
                "absolute top-[2px] h-[13px] w-[13px] rounded-full bg-card transition-all " +
                (isAvailable ? "start-[calc(100%-15px)]" : "start-[2px]")
              }
            />
          </span>
        </button>
      </div>
    </header>
  );
}

/* الشريط السفلي: أرقام سريعة فوق + التابات الأربعة تحت */
function BottomBar({ tab, onTabChange, courier, deliveredCount }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 w-full rounded-t-card border-t border-line bg-card py-1.5">
      <div className="flex flex-col gap-2 px-3 md:px-6 lg:flex-row lg:items-center lg:gap-6">
        <div className="flex items-center justify-between gap-2 border-b border-line pb-2 text-xs text-muted lg:grow lg:justify-start lg:gap-6 lg:border-b-0 lg:pb-0">
          <span className="flex items-center gap-1">
            <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-info-soft text-info">
              <Icon name="cash" size={13} />
            </span>
            الكاش معاك: <b className="font-bold text-ink">{courier?.cashOnHand ?? 0}</b> ج.م
          </span>

          <span>
            <b className="font-bold text-ink">{deliveredCount}</b> طلب منجز
          </span>

          <span className="lg:hidden">
            <Icon name="chevronLeft" size={16} />
          </span>
        </div>

        <nav className="flex gap-1" aria-label="شاشات التطبيق">
          <Tab
            icon="orders"
            label="الطلبات"
            active={tab === "orders"}
            onClick={() => onTabChange("orders")}
          />
          <Tab
            icon="map"
            label="الخريطة"
            active={tab === "map"}
            onClick={() => onTabChange("map")}
          />
          <Tab
            icon="truck"
            label="النقل"
            active={tab === "vehicle"}
            onClick={() => onTabChange("vehicle")}
          />
          <Tab
            icon="wallet"
            label="المحفظة"
            active={tab === "wallet"}
            onClick={() => onTabChange("wallet")}
          />
          <Tab
            icon="user"
            label="الحساب"
            active={tab === "account"}
            onClick={() => onTabChange("account")}
          />
        </nav>
      </div>
    </div>
  );
}

/* شريط رسالة (نجاح/خطأ/تنبيه) تحت الهيدر */
function Banner({ notice, onClose }) {
  const tones = {
    success: "bg-success-soft text-success",
    error: "bg-danger-soft text-danger",
    info: "bg-info-soft text-info",
  };
  const icons = { success: "check", error: "alert", info: "clock" };

  return (
    <div
      role="status"
      className={
        "mx-3 mt-2 flex items-start gap-2 rounded-btn px-3 py-2 text-xs font-medium md:mx-6 " +
        tones[notice.type]
      }
    >
      <Icon name={icons[notice.type]} size={14} className="mt-[2px] shrink-0" />
      <span className="grow">{notice.text}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="إغلاق الرسالة"
        className="shrink-0 opacity-70 transition-opacity hover:opacity-100"
      >
        <Icon name="x" size={13} />
      </button>
    </div>
  );
}

/* شاشة الانتظار / الخطأ: عمرها ما بتسيب الشاشة فاضية */
function BootScreen({ phase, error, onRetry }) {
  const loading = phase === "loading";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="w-full rounded-b-card bg-navy px-3 py-2 text-white md:px-6">
        <span className="text-lg leading-[1.5] font-extrabold tracking-[0.5px]">مسار</span>
      </header>

      <main className="flex grow items-center justify-center px-3 py-6 md:px-6">
        <div className={CARD + " w-full max-w-[420px] p-5 text-center"}>
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-info-soft text-primary">
            {loading ? (
              <Icon name="refresh" size={22} className="animate-spin" />
            ) : (
              <Icon name="alert" size={22} />
            )}
          </div>

          <h1 className="text-lg font-bold">
            {loading ? "بيتصل بالسيرفر..." : "مش قادرين نوصل للسيرفر"}
          </h1>

          <p className="mt-1 text-xs text-muted">
            {loading
              ? "السيرفر بينام لما مفيش استخدام، فأول اتصال ممكن ياخد نص دقيقة. استنى شوية."
              : error || "اتأكد من النت وجرّب تاني."}
          </p>

          {!loading && (
            <Button variant="primary" className="mt-4 w-full" onClick={onRetry}>
              <Icon name="refresh" size={15} />
              إعادة المحاولة
            </Button>
          )}
        </div>
      </main>
    </div>
  );
}

/* ---------- 6) الشاشة الرئيسية ---------- */

export default function CourierApp() {
  /* حالة التحميل: loading / ready / error */
  const [phase, setPhase] = useState("loading");
  const [errorText, setErrorText] = useState("");

  /* بيانات السيرفر */
  const [courier, setCourier] = useState(null);
  /* كود التسليم مطلوب ولا لأ — من /meta */
  const [needsCode, setNeedsCode] = useState(false);
  const [available, setAvailable] = useState([]);
  const [mine, setMine] = useState([]);

  /* واجهة */
  const [tab, setTab] = useState("orders");
  const [selectedId, setSelectedId] = useState(null);
  const [dismissed, setDismissed] = useState([]);
  const [notice, setNotice] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [otp, setOtp] = useState("");
  const [notifications, setNotifications] = useState(true);
  /* الوضع الداكن محفوظ في localStorage، فالريفريش مش بيرجّعه فاتح. */
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem("masar-theme") === "dark";
    } catch {
      return false;
    }
  });

  /* الوضع الداكن بميكانيزم التيم: data-theme على <html>.
     بنأجّله فريم واحد لأن App.jsx بيحط data-theme في effect الأب،
     وeffect الأب بيشتغل بعد effect الابن. */
  useEffect(() => {
    try {
      localStorage.setItem("masar-theme", dark ? "dark" : "light");
    } catch {}

    const frame = requestAnimationFrame(() => {
      document.documentElement.dataset.theme = dark ? "dark" : "light";
    });

    return () => cancelAnimationFrame(frame);
  }, [dark]);

  /* حالة إرسال الموقع كل 30 ثانية */
  const [geo, setGeo] = useState({ state: "waiting", lastSent: null, message: "" });
  const [geoRetry, setGeoRetry] = useState(0);

  /* الساعة الداخلية للعدّاد */
  const [now, setNow] = useState(() => Date.now());
  /* آخر إحداثيات وصلت من المتصفح — بنبعتها كل 30 ثانية */
  const lastFix = useRef(null);
  const sendingFix = useRef(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  /* ===== إرسال الموقع كل 30 ثانية =====
     PATCH /couriers/me/location { location: { lat, lng } }
     - لو النت قطع أو السيرفر نام: مفيش crash، بنسيب آخر إحداثيات
       وبنعيد كل 30 ثانية وأول ما النت يرجع (حدث online).
     - لو المستخدم رفض الإذن: رسالة واضحة + زر «جرّب تاني».
     - التنظيف عند unmount: clearWatch + clearInterval + شيل المستمع. */
  useEffect(() => {
    if (phase !== "ready") return undefined;

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeo({ state: "unsupported", lastSent: null, message: "" });
      return undefined;
    }

    let stopped = false;
    let watchId = null;
    let timer = null;
    /* ميعاد الإرسال الجاي — بيمنع إن كل تحديث موقع يبعت أسرع من 30 ثانية */
    let nextSendAt = 0;

    const send = async () => {
      const fix = lastFix.current;
      if (!fix || sendingFix.current) return;
      if (Date.now() < nextSendAt) return;

      sendingFix.current = true;
      try {
        /* sendLocation بتاعة التيم: بتحفظ آخر نقطة في المتصفح
           وتبعتها أول ما النت يرجع، وبتسيّب اللي أقدم من دقيقتين. */
        const sent = await sendLocation({ lat: fix.lat, lng: fix.lng });
        nextSendAt = Date.now() + (sent ? 28000 : 10000);

        if (!stopped) {
          setGeo((g) =>
            sent
              ? { state: "ok", lastSent: Date.now(), message: "" }
              : { state: "retry", lastSent: g.lastSent, message: "" }
          );
        }
      } catch (e) {
        /* offline أو السيرفر مردش — بنعيد بعد 10 ثواني */
        nextSendAt = Date.now() + 10000;
        if (!stopped) {
          setGeo((g) => ({
            state: "retry",
            lastSent: g.lastSent,
            message: actionErrorMessage(e),
          }));
        }
      } finally {
        sendingFix.current = false;
      }
    };

    const onFix = (pos) => {
      lastFix.current = {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
      };
      setGeo((g) => (g.state === "denied" || g.state === "unsupported" ? g : { ...g }));
      send();
    };

    const onGeoError = (err) => {
      if (err && err.code === 1) {
        setGeo({ state: "denied", lastSent: null, message: "" });
        setNotice({
          type: "error",
          text: "إذن الموقع مقفول — من غير موقعك الطلبات اللي بتتوزّع تلقائي مش هتوصلك. افتح الإذن من إعدادات المتصفح.",
        });
      } else {
        setGeo((g) => (g.state === "ok" ? g : { state: "retry", lastSent: g.lastSent, message: "" }));
      }
    };

    watchId = navigator.geolocation.watchPosition(onFix, onGeoError, {
      enableHighAccuracy: false,
      maximumAge: 20000,
      timeout: 20000,
    });

    /* كل 10 ثواني بنحاول، والبوابة فوق بتخلي الإرسال الفعلي كل 30 ثانية */
    timer = setInterval(send, 10000);

    /* أول ما النت يرجع بنبعت على طول + تفريغ أي نقطة محفوظة */
    const onOnline = () => send();
    window.addEventListener("online", onOnline);
    const stopSync = startLocationSync();

    return () => {
      stopped = true;
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      if (timer) clearInterval(timer);
      window.removeEventListener("online", onOnline);
      stopSync();
    };
  }, [phase, geoRetry]);

  /* ===== قراءة البيانات ===== */
  const loadData = useCallback(async ({ initial = false, quiet = false } = {}) => {
    if (initial) {
      setPhase("loading");
      setErrorText("");
    } else if (!quiet) {
      setRefreshing(true);
    }

    try {
      const [me, avail, mineList, meta] = await Promise.all([
        withTimeout(api.myCourier()),
        withTimeout(api.listOrders({ scope: "available" })),
        withTimeout(api.listOrders({ scope: "mine" })),
        /* إعدادات السيرفر: كود التسليم */
        withTimeout(api.meta()).catch(() => null),
      ]);

      setCourier(me);
      setAvailable(avail);
      setMine(mineList);
      if (meta) setNeedsCode(Boolean(meta.requireDeliveryCode));
      setPhase("ready");
      setErrorText("");
    } catch (e) {
      /* الجلسة بتبقى خلصت: api.js بيمسحها، فبنرجّع المستخدم لشاشة الدخول */
      if (e.status === 401) {
        window.location.assign("/login/courier");
        return;
      }

      const text = actionErrorMessage(e);

      if (initial || !courier) {
        setErrorText(text);
        setPhase("error");
      } else if (!quiet) {
        setNotice({ type: "error", text });
      }
    } finally {
      setRefreshing(false);
    }
  }, [courier]);

  useEffect(() => {
    loadData({ initial: true });
    // مرة واحدة عند فتح التطبيق
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ===== المشتقات ===== */
  /* طلبات التجار اللي بيقبلوا المرتجع الأول */
  const availableList = available
    .filter((o) => !dismissed.includes(o.id))
    .sort((a, b) => (b.priority ? 1 : 0) - (a.priority ? 1 : 0));
  const selected =
    availableList.find((o) => o.id === selectedId) || availableList[0] || null;

  const activeOrder =
    [...mine]
      .filter((o) => ACTIVE_STATUSES.includes(o.status))
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))[0] || null;

  const deliveredCount = mine.filter((o) => o.status === "DELIVERED").length;

  /* عرض تلقائي مستني تأكيد: السيرفر بيحط respondBy على الطلب المسنود */
  const respondBy = activeOrder?.status === "ASSIGNED" ? activeOrder.dispatch?.respondBy : null;
  const secondsLeft = respondBy ? Math.max(0, Math.ceil((new Date(respondBy).getTime() - now) / 1000)) : 0;
  const hasDeadline = Boolean(respondBy);

  /* تحديث تلقائي كل 20 ثانية، والشاشة ظاهرة بس */
  const reload = useRef(null);
  useEffect(() => {
    reload.current = loadData;
  });
  useEffect(() => {
    if (phase !== "ready") return undefined;
    const tick = () => {
      if (document.visibilityState === "visible") reload.current({ quiet: true });
    };
    const id = setInterval(tick, 20000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [phase]);

  /* تنبيه صوتي لما طلب جديد يظهر (مش في أول تحميل) */
  const knownIds = useRef(null);
  useEffect(() => {
    if (phase !== "ready") return;
    const ids = [...available.map((o) => o.id), ...(respondBy ? [activeOrder.id] : [])];
    const fresh = knownIds.current && ids.some((id) => !knownIds.current.has(id));
    knownIds.current = new Set([...(knownIds.current || []), ...ids]);
    if (fresh && notifications) beep();
  }, [phase, available, respondBy, activeOrder?.id, notifications]);

  /* ===== الأكشنز ===== */
  async function act(orderId, request, successText) {
    setBusyId(orderId);
    setNotice(null);

    try {
      await request();
      await loadData();
      if (successText) setNotice({ type: "success", text: successText });
    } catch (e) {
      const text = actionErrorMessage(e);
      if (e.status === 401) {
        window.location.assign("/login/courier");
      } else {
        setNotice({ type: "error", text });
        await loadData();
      }
    } finally {
      setBusyId(null);
    }
  }

  const acceptOrder = (order) =>
    act(
      order.id,
      () => withTimeout(api.acceptOrder(order.id)),
      "تم قبول الطلب — بقى في «الطلب الحالي»."
    );

  const confirmOffer = (order) =>
    act(order.id, () => withTimeout(api.confirmOrder(order.id)), "اتأكد الطلب — روح استلمه من المحل.");

  const releaseOrder = (order) => {
    if (!window.confirm("ترجّع الطلب للقايمة؟ مندوب تاني هياخده.")) return;
    act(order.id, () => withTimeout(api.updateStatus(order.id, "CREATED", "المندوب مش هيقدر يوصّله")), "الطلب رجع للقايمة.");
  };

  const delayOrder = (order) =>
    act(order.id, () => withTimeout(api.updateStatus(order.id, "DELAYED", "المندوب بلّغ إنه هيتأخر")), "العميل هيشوف إن الطلب اتأخر شوية.");

  const rejectOrder = (order) => {
    setDismissed((list) => [...list, order.id]);
    setNotice({
      type: "info",
      text: "الطلب اتشال من قايمتك — لسه ظاهر لباقي المناديب.",
    });
  };

  const startDelivery = (order) =>
    act(
      order.id,
      () =>
        withTimeout(api.updateStatus(order.id, "IN_DELIVERY")),
      "الطلب في الطريق للعميل."
    );

  const deliverOrder = (order) => {
    if (!window.confirm(isPaid(order) ? "الطلب مدفوع بالفيزا، ما تاخدش فلوس. سلّمته للعميل؟" : "استلمت " + collectAmount(order) + " ج.م من العميل وسلّمته الطلب؟")) return;
    act(
      order.id,
      () => withTimeout(api.updateStatus(order.id, "DELIVERED", "", needsCode ? otp : undefined)),
      "تم تسليم الطلب ✅"
    ).then(() => setOtp(""));
  };

  const returnOrder = (order, note) =>
    act(
      order.id,
      () =>
        withTimeout(api.updateStatus(order.id, "RETURNED", note)),
      "تم إرجاع الطلب للتاجر — 3 طلبات مجانية بتتضاف ليك."
    );

  async function toggleStatus() {
    if (!courier || statusBusy) return;

    const next = courier.status === "AVAILABLE" ? "OFFLINE" : "AVAILABLE";
    setStatusBusy(true);
    setNotice(null);

    try {
      const res = await withTimeout(api.setMyAvailability(next));
      setCourier(res?.id ? res : { ...courier, status: next });
      setNotice({
        type: "success",
        text:
          next === "AVAILABLE"
            ? "بقيت متاح — الطلبات هتوصلك."
            : "بقيت غير متاح — مش هتوصلك طلبات جديدة.",
      });
    } catch (e) {
      setNotice({ type: "error", text: actionErrorMessage(e) });
    } finally {
      setStatusBusy(false);
    }
  }

  if (phase !== "ready") {
    return (
      <BootScreen
        phase={phase}
        error={errorText}
        onRetry={() => loadData({ initial: true })}
      />
    );
  }

  return (
    /* الغلاف الخارجي: كلاس الوضع الداكن بيتحط هنا، فكل المتغيرات
       (الكروت، النصوص، الحدود) بتتقلب جواه ولوحدها. */
    <div
      className={
        "flex min-h-screen flex-col bg-page text-ink pb-[112px] lg:pb-[84px]"
      }
    >
      <Header
        courier={courier}
        onToggleStatus={toggleStatus}
        statusBusy={statusBusy}
        onRefresh={() => loadData()}
        refreshing={refreshing}
        dark={dark}
        onToggleTheme={() => setDark((v) => !v)}
      />

      {notice && <Banner notice={notice} onClose={() => setNotice(null)} />}

      <main className="flex w-full grow flex-col px-3 py-4 md:px-6">
        {tab === "orders" && (
          <OrdersScreen
            available={availableList}
            selected={selected}
            onSelect={setSelectedId}
            onAccept={acceptOrder}
            onReject={rejectOrder}
            activeOrder={activeOrder}
            onConfirm={confirmOffer}
            onRelease={releaseOrder}
            onDelay={delayOrder}
            onStartDelivery={startDelivery}
            onDeliver={deliverOrder}
            onReturn={returnOrder}
            busyId={busyId}
            secondsLeft={secondsLeft}
            hasDeadline={hasDeadline}
            needsCode={needsCode}
            otp={otp}
            setOtp={setOtp}
            courier={courier}
            onRefresh={() => loadData()}
            refreshing={refreshing}
            onGoMap={() => setTab("map")}
          />
        )}

        {tab === "map" && (
          <MapScreen
            needsCode={needsCode}
            hasDeadline={hasDeadline}
            activeOrder={activeOrder}
            courier={courier}
            onStartDelivery={startDelivery}
            onDeliver={deliverOrder}
            onReturn={returnOrder}
            busyId={busyId}
            onGoOrders={() => setTab("orders")}
          />
        )}

        {tab === "vehicle" && (
          <VehicleJobsScreen
            courier={courier}
            onCourierChange={setCourier}
            onNotice={setNotice}
          />
        )}

        {tab === "wallet" && (
          <WalletScreen
            courier={courier}
            mine={mine}
            onRefresh={() => loadData()}
            refreshing={refreshing}
          />
        )}

        {tab === "account" && (
          <AccountScreen
            courier={courier}
            onToggleStatus={toggleStatus}
            statusBusy={statusBusy}
            notifications={notifications}
            onToggleNotifications={() => setNotifications((v) => !v)}
            geo={geo}
            onRetryLocation={() => setGeoRetry((n) => n + 1)}
          />
        )}
      </main>

      <BottomBar
        tab={tab}
        onTabChange={setTab}
        courier={courier}
        deliveredCount={deliveredCount}
      />
    </div>
  );
}
