/* ============================================================
   RequestVehicle.jsx — صفحة «اطلب عربية» (نقل بضاعة)
   ------------------------------------------------------------
   صفحة عامة للعميل على /vehicle — مش محتاجة تسجيل دخول
   (App.jsx بيعرضها جوه Frame، فالهيدر جاي من هناك).

   - الأسعار: GET /api/vehicle-requests/pricing ← api.vehiclePricing()
     (لو السيرفر مش راضي، بنستخدم نفس الأرقام اللي في السيرفر).
   - الإرسال: POST /api/vehicle-requests ← api.requestVehicle(form)
     الحقول المطلوبة في السيرفر: vehicleType, pickupAddress,
     dropoffAddress, distanceKm, scheduledAt, cargoDescription,
     contactName, contactPhone (+ governorate اختياري بس بنبعته).
   - المسافة: العميل بيحدد النقطتين على الخريطة، وإحنا بنحسب المسافة
     بالخط المستقيم ونحطها في الخانة (ويقدر يعدّلها لو عايز).
   - السعر التقديري بيتحسب في الصفحة بنفس معادلة السيرفر
     (base + perKm × المسافة)، والسيرفر بيرجّعه في الرد النهائي.

   نفس نظام تصميم مسار: توكنز Tailwind v4 (bg-card، border-line،
   text-ink، text-muted، bg-primary، rounded-card، rounded-btn)،
   عربي RTL، وزراير 48px على الموبايل.
   ============================================================ */

import { useEffect, useMemo, useState } from "react";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { MapContainer, Marker, TileLayer, useMapEvents } from "react-leaflet";
import { api } from "../../shared/api.js";
import { latinDigits } from "../../shared/AuthShell.jsx";
import { GOVERNORATES, governorateName } from "../../shared/governorates.js";
import { OSM_TILES } from "../../shared/mapTiles.js";

/* ---------- الثوابت ---------- */

const CARD = "rounded-card border border-line bg-card shadow-card";
const INPUT =
  "h-10 w-full rounded-btn border border-line bg-page px-3 py-1.5 text-sm outline-none transition-shadow focus:border-primary focus:ring-[3px] focus:ring-info-soft";
const INPUT_BAD =
  "h-10 w-full rounded-btn border border-danger bg-card px-3 py-1.5 text-sm outline-none transition-shadow focus:ring-[3px] focus:ring-danger-soft";

/* الأنواع اللي بتنفع لنقل البضاعة (الدراجة مش من ضمنها) */
const VEHICLES = [
  { id: "motorcycle", label: "دراجة نارية", hint: "شنطة أو كرتونة صغيرة" },
  { id: "car", label: "عربية", hint: "حاجات خفيفة ومتوسطة" },
  { id: "quarter_truck", label: "ربع نقل", hint: "عفش شقة صغيرة" },
  { id: "half_truck", label: "نص نقل", hint: "نقل أكبر" },
];

/* نفس أرقام server/src/constants.js — لو الـ API وقع */
const FALLBACK_PRICING = {
  motorcycle: { base: 30, perKm: 4 },
  car: { base: 60, perKm: 6 },
  quarter_truck: { base: 150, perKm: 10 },
  half_truck: { base: 250, perKm: 14 },
};

const PHONE_RE = /^[0-9]{8,15}$/;

const money = (n) =>
  `${Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })} ج.م`;

/* المسافة بالخط المستقيم بين نقطتين (كم) — نفس حساب CourierApp */
function straightKm(a, b) {
  if (!a || !b) return null;
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}

/* «بكرة 10:00 ص» للعرض تحت الحقل */
function readWhen(local) {
  if (!local) return "";
  const d = new Date(local);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
    timeZone: "Africa/Cairo",
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

/* قيمة ابتدائية لخانة التاريخ: بكرة الساعة 10 صباحًا */
function tomorrowTen() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/* ---------- الأيقونات ---------- */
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
  alert: (
    <>
      <path d="M12 3 2 20h20z" />
      <path d="M12 9v5M12 17h.01" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
    </>
  ),
  phone: (
    <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
  ),
  map: (
    <>
      <path d="M1 6l7-3 8 3 7-3v15l-7 3-8-3-7 3z" />
      <path d="M8 3v15M16 6v15" />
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

/* سطر واحد من الفورم: ليبل + الحقل + رسالة الخطأ */
function Field({ id, label, required, error, hint, children }) {
  return (
    <div className="mb-3 last:mb-0">
      <label className="mb-1.5 inline-block text-xs font-medium text-muted" htmlFor={id}>
        {label} {required && <span className="text-danger">*</span>}
      </label>

      {children}

      {error ? (
        <p className="mt-1 flex items-center gap-1 text-xs font-medium text-danger">
          <Icon name="alert" size={11} />
          {error}
        </p>
      ) : (
        hint && <p className="mt-1 text-xs text-muted">{hint}</p>
      )}
    </div>
  );
}

/* عنوان كارت بأيقونة ملوّنة */
function CardHead({ icon, title }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
        <Icon name={icon} size={15} />
      </span>
      <h2 className="text-lg font-semibold">{title}</h2>
    </div>
  );
}

/* ---------- خريطة تحديد النقطتين ---------- */

const pickupIcon = L.divIcon({
  className: "",
  iconSize: [16, 16],
  html: '<div class="masar-marker" style="--dot:#10B981"></div>',
});
const dropoffIcon = L.divIcon({
  className: "",
  iconSize: [16, 16],
  html: '<div class="masar-marker" style="--dot:#EF4444"></div>',
});

function ClickToPick({ onPick }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

/* خريطة واحدة، والضغطة بتحط النقطة المختارة (تحميل / تسليم) */
function PickMap({ governorate, pickup, dropoff, active, onPick, onMove }) {
  const center = useMemo(() => {
    if (pickup && dropoff) {
      return [(pickup.lat + dropoff.lat) / 2, (pickup.lng + dropoff.lng) / 2];
    }
    if (pickup) return [pickup.lat, pickup.lng];
    if (dropoff) return [dropoff.lat, dropoff.lng];
    const g = GOVERNORATES.find((x) => x.id === governorate) || GOVERNORATES[0];
    return g.center;
  }, [governorate, pickup, dropoff]);

  return (
    <div
      className="isolate overflow-hidden rounded-btn border border-line"
      dir="ltr"
      style={{ height: "max(240px, min(45vh, 420px))" }}
    >
      <MapContainer
        key={governorate}
        center={center}
        zoom={12}
        style={{ height: "100%", cursor: "crosshair" }}
      >
        <TileLayer
          url={OSM_TILES.url}
          maxZoom={19}
          attribution={OSM_TILES.attribution}
        />

        <ClickToPick onPick={onPick} />

        {pickup && (
          <Marker
            position={[pickup.lat, pickup.lng]}
            icon={pickupIcon}
            title="نقطة التحميل"
            draggable
            eventHandlers={{
              dragend: (e) => {
                const p = e.target.getLatLng();
                onMove("pickup")({ lat: p.lat, lng: p.lng });
              },
            }}
          />
        )}

        {dropoff && (
          <Marker
            position={[dropoff.lat, dropoff.lng]}
            icon={dropoffIcon}
            title="نقطة التسليم"
            draggable
            eventHandlers={{
              dragend: (e) => {
                const p = e.target.getLatLng();
                onMove("dropoff")({ lat: p.lat, lng: p.lng });
              },
            }}
          />
        )}
      </MapContainer>

      <span className="sr-only">
        الخريطة بتحدد النقطة الحالية: {active === "pickup" ? "التحميل" : "التسليم"}
      </span>
    </div>
  );
}

/* ---------- الصفحة ---------- */
export default function RequestVehicle() {
  const [form, setForm] = useState({
    vehicleType: "quarter_truck",
    governorate: "CAIRO",
    pickupAddress: "",
    dropoffAddress: "",
    distanceKm: "",
    scheduledAt: tomorrowTen(),
    cargoDescription: "",
    contactName: "",
    contactPhone: "",
  });

  const [pickup, setPickup] = useState(null);
  const [dropoff, setDropoff] = useState(null);
  const [activePoint, setActivePoint] = useState("pickup");

  const [pricing, setPricing] = useState(FALLBACK_PRICING);
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [serverError, setServerError] = useState("");
  const [sent, setSent] = useState(null);

  /* الأسعار من السيرفر (لو فشل بنكمل بالأرقام الثابتة) */
  useEffect(() => {
    let alive = true;

    api
      .vehiclePricing()
      .then((data) => {
        if (alive && data?.pricing) setPricing(data.pricing);
      })
      .catch(() => {});

    return () => {
      alive = false;
    };
  }, []);

  const set = (key) => (e) => {
    const value = e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  /* تحديد نقطة على الخريطة */
  const putPoint = (which) => (point) => {
    if (which === "pickup") setPickup(point);
    else setDropoff(point);

    const a = which === "pickup" ? point : pickup;
    const b = which === "dropoff" ? point : dropoff;
    const km = straightKm(a, b);

    if (km) {
      setForm((f) => ({ ...f, distanceKm: String(km) }));
      setErrors((prev) => {
        if (!prev.distanceKm) return prev;
        const next = { ...prev };
        delete next.distanceKm;
        return next;
      });
    }
  };

  const movePoint = (which) => (point) => putPoint(which)(point);

  /* السعر التقديري بنفس معادلة السيرفر */
  const price = useMemo(() => {
    const p = pricing[form.vehicleType];
    const km = Number(form.distanceKm);
    if (!p || !km || Number.isNaN(km)) return null;
    return Math.round((p.base + p.perKm * km) * 100) / 100;
  }, [pricing, form.vehicleType, form.distanceKm]);

  /* ===== التحقق قبل الإرسال ===== */
  function validate() {
    const e = {};

    if (!form.vehicleType) e.vehicleType = "اختار نوع العربية.";

    if (!form.pickupAddress.trim()) e.pickupAddress = "اكتب مكان التحميل.";
    if (!form.dropoffAddress.trim()) e.dropoffAddress = "اكتب مكان التسليم.";

    const km = Number(form.distanceKm);
    if (!form.distanceKm) e.distanceKm = "حدد المسافة التقريبية بالكيلومتر.";
    else if (Number.isNaN(km) || km < 0.1) e.distanceKm = "المسافة لازم تكون أكبر من صفر.";
    else if (km > 2000) e.distanceKm = "المسافة كبيرة أوي — راجع الرقم.";

    if (!form.scheduledAt) e.scheduledAt = "اختار ميعاد النقل.";
    else if (new Date(form.scheduledAt).getTime() < Date.now()) {
      e.scheduledAt = "الميعاد اللي اختارته فات — اختار ميعاد جاي.";
    }

    if (form.cargoDescription.trim().length < 3) {
      e.cargoDescription = "اكتب إيه اللي هيتنقل (٣ حروف على الأقل).";
    }

    if (form.contactName.trim().length < 3) e.contactName = "اكتب اسمك بالكامل.";

    const phone = latinDigits(form.contactPhone).replace(/[\s-]/g, "");
    if (!phone) e.contactPhone = "رقم الموبايل مطلوب.";
    else if (!PHONE_RE.test(phone)) e.contactPhone = "الرقم لازم يكون أرقام بس (٨–١٥ رقم).";

    return e;
  }

  /* ===== الإرسال ===== */
  async function handleSubmit(event) {
    event.preventDefault();
    if (sending || sent) return; // منع الإرسال مرتين

    setServerError("");
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      const first = document.getElementById("rv-" + Object.keys(found)[0]);
      if (first) first.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    const payload = {
      vehicleType: form.vehicleType,
      governorate: form.governorate,
      pickupAddress: form.pickupAddress.trim(),
      dropoffAddress: form.dropoffAddress.trim(),
      distanceKm: Number(form.distanceKm),
      scheduledAt: new Date(form.scheduledAt).toISOString(),
      cargoDescription: form.cargoDescription.trim(),
      contactName: form.contactName.trim(),
      contactPhone: latinDigits(form.contactPhone).replace(/[\s-]/g, ""),
    };
    /* النقطتين على الخريطة — اختياري، السيرفر بيحتفظ بيهم لو موجودين */
    if (pickup) payload.pickupLocation = pickup;
    if (dropoff) payload.dropoffLocation = dropoff;

    setSending(true);

    try {
      const res = await api.requestVehicle(payload);
      setSent(res);
    } catch (e) {
      if (e.code === "VALIDATION_ERROR" && e.details) {
        const mapped = {};
        Object.keys(e.details).forEach((key) => {
          mapped[key] = "القيمة دي مش مقبولة — راجعها.";
        });
        setErrors(mapped);
        setServerError("في حقول محتاجة مراجعة، شوف تحت كل حقل.");
      } else if (e.status) {
        setServerError("السيرفر رفض الطلب. جرّب تاني بعد شوية.");
      } else {
        setServerError("مفيش اتصال بالسيرفر — اتأكد من النت وجرّب تاني.");
      }
    } finally {
      setSending(false);
    }
  }

  /* ===== شاشة النجاح ===== */
  if (sent) {
    return (
      <div className="mx-auto max-w-xl py-2">
        <section className={CARD + " p-5 text-center"}>
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-success-soft text-success">
            <Icon name="check" size={24} />
          </div>

          <h1 className="text-lg font-bold">طلب العربية اتسجل</h1>
          <p className="mt-1 text-xs text-muted">
            الطلب اتبعت للمناديب اللي معاهم{" "}
            <b className="text-ink">
              {VEHICLES.find((v) => v.id === sent.vehicleType)?.label || sent.vehicleType}
            </b>{" "}
            في {governorateName(sent.governorate)}.
          </p>

          <div className="mt-4 grid gap-2 rounded-btn bg-page p-3 text-start text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">رقم الطلب</span>
              <b dir="ltr">{sent.id}</b>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">من</span>
              <b className="text-end">{sent.pickupAddress}</b>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">إلى</span>
              <b className="text-end">{sent.dropoffAddress}</b>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">الميعاد</span>
              <b>{readWhen(form.scheduledAt)}</b>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">السعر التقديري</span>
              <b className="text-primary">{money(sent.estimatedPrice ?? price)}</b>
            </div>
          </div>

          <p className="mt-3 text-xs leading-[1.8] text-muted">
            السعر تقديري وبيتحسب على المسافة ونوع العربية. المندوب هيكلّمك على{" "}
            <b dir="ltr">{sent.contactPhone}</b>.
          </p>

          {/* لينك المتابعة — من غير حساب، ومن غير رقم تليفون */}
          {sent.trackingPath && (
            <>
              <a
                href={sent.trackingPath}
                className="btn btn-masar-primary btn-touch mt-4 w-full"
              >
                <Icon name="pin" size={17} />
                تابع طلبك
              </a>
              <p className="mt-2 text-xs leading-[1.8] text-muted">
                من اللينك ده تعرف حالة الطلب ومين المندوب اللي خده — خليه معاك.
              </p>
            </>
          )}

          <button
            type="button"
            onClick={() => window.location.assign("/")}
            className="btn btn-masar-outline mt-2 w-full"
          >
            رجوع للرئيسية
          </button>
        </section>
      </div>
    );
  }

  /* ===== الفورم ===== */
  return (
    <div className="py-2">
      <h1 className="mb-1">اطلب عربية</h1>
      <p className="mb-4 max-w-[60ch] text-[13px] leading-[1.8] text-muted">
        محتاج تنقل حاجة؟ اختار نوع العربية، حدد من فين لفين، وسيب بياناتك —
        والمناديب اللي معاهم نفس العربية هيشوفوا طلبك.
      </p>

      <form className="grid items-start gap-4 lg:grid-cols-2" onSubmit={handleSubmit} noValidate>
        <div className="grid gap-4">
        {/* ----- نوع العربية ----- */}
        <section className={CARD}>
          <div className="p-4">
            <CardHead icon="truck" title="نوع العربية" />

            <div className="flex flex-wrap gap-2">
              {VEHICLES.map((v) => {
                const p = pricing[v.id];
                const chosen = form.vehicleType === v.id;

                return (
                  <span key={v.id} className="grow basis-[calc(50%-0.25rem)]">
                    <input
                      type="radio"
                      name="vehicleType"
                      id={"rv-vehicle-" + v.id}
                      className="peer sr-only"
                      checked={chosen}
                      onChange={() => {
                        setForm((f) => ({ ...f, vehicleType: v.id }));
                        setErrors((prev) => {
                          if (!prev.vehicleType) return prev;
                          const next = { ...prev };
                          delete next.vehicleType;
                          return next;
                        });
                      }}
                    />
                    <label
                      htmlFor={"rv-vehicle-" + v.id}
                      className="flex h-full cursor-pointer flex-col items-center justify-center gap-[2px] rounded-btn border border-line bg-card px-2 py-2.5 text-center transition-colors hover:border-primary peer-checked:border-primary peer-checked:bg-primary peer-checked:text-white"
                    >
                      <span className="text-sm font-semibold">{v.label}</span>
                      <span className="text-[11px] opacity-80">{v.hint}</span>
                      {p && (
                        <span className="text-[11px] font-medium">
                          من {money(p.base)} + {p.perKm} ج.م لكل كم
                        </span>
                      )}
                    </label>
                  </span>
                );
              })}
            </div>

            {errors.vehicleType && (
              <p className="mt-1 flex items-center gap-1 text-xs font-medium text-danger">
                <Icon name="alert" size={11} />
                {errors.vehicleType}
              </p>
            )}
          </div>
        </section>

        {/* ----- المسار ----- */}
        <section className={CARD}>
          <div className="p-4">
            <CardHead icon="map" title="من فين لفين" />

            <Field id="rv-governorate" label="المحافظة" hint="نفس محافظة التحميل">
              <select
                id="rv-governorate"
                className={INPUT + " appearance-none"}
                value={form.governorate}
                onChange={(e) => {
                  /* النقط القديمة كانت في محافظة تانية */
                  set("governorate")(e);
                  setPickup(null);
                  setDropoff(null);
                  setActivePoint("pickup");
                }}
              >
                {GOVERNORATES.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </Field>

            <Field
              id="rv-pickupAddress"
              label="التحميل من"
              required
              error={errors.pickupAddress}
              hint="العنوان بالتفصيل — الشارع وعلامة مميزة"
            >
              <input
                id="rv-pickupAddress"
                className={errors.pickupAddress ? INPUT_BAD : INPUT}
                type="text"
                maxLength={200}
                placeholder="مثال: مدينة نصر، شارع عباس العقاد، عمارة ١٢"
                value={form.pickupAddress}
                onChange={set("pickupAddress")}
              />
            </Field>

            <Field
              id="rv-dropoffAddress"
              label="التسليم في"
              required
              error={errors.dropoffAddress}
              hint="العنوان بالتفصيل — الشارع وعلامة مميزة"
            >
              <input
                id="rv-dropoffAddress"
                className={errors.dropoffAddress ? INPUT_BAD : INPUT}
                type="text"
                maxLength={200}
                placeholder="مثال: الزقازيق، شارع المديرية، برج النور"
                value={form.dropoffAddress}
                onChange={set("dropoffAddress")}
              />
            </Field>

            {/* الخريطة */}
            <div className="mb-2 flex gap-1 rounded-btn border border-line bg-page p-1">
              <button
                type="button"
                onClick={() => setActivePoint("pickup")}
                aria-pressed={activePoint === "pickup"}
                className={
                  "flex flex-1 items-center justify-center gap-1 rounded-btn px-2 py-2 text-xs font-semibold transition-colors " +
                  (activePoint === "pickup"
                    ? "bg-success-soft text-success"
                    : "text-muted hover:text-ink")
                }
              >
                <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
                حدد التحميل
              </button>

              <button
                type="button"
                onClick={() => setActivePoint("dropoff")}
                aria-pressed={activePoint === "dropoff"}
                className={
                  "flex flex-1 items-center justify-center gap-1 rounded-btn px-2 py-2 text-xs font-semibold transition-colors " +
                  (activePoint === "dropoff"
                    ? "bg-danger-soft text-danger"
                    : "text-muted hover:text-ink")
                }
              >
                <span className="h-2 w-2 rounded-full bg-danger" aria-hidden="true" />
                حدد التسليم
              </button>
            </div>

            <PickMap
              governorate={form.governorate}
              pickup={pickup}
              dropoff={dropoff}
              active={activePoint}
              onPick={(point) => {
                putPoint(activePoint)(point);
                /* بعد التحميل الضغطة الجاية تبقى للتسليم لوحدها */
                if (activePoint === "pickup" && !dropoff) setActivePoint("dropoff");
              }}
              onMove={movePoint}
            />

            <p className="mt-1 text-xs text-muted">
              دوس على الخريطة تحط النقطة المختارة، واسحب العلامة لو محتاج تظبطها.
            </p>

            <div className="mt-3">
              <Field
                id="rv-distanceKm"
                label="المسافة التقريبية (كم)"
                required
                error={errors.distanceKm}
                hint={
                  pickup && dropoff
                    ? "محسوبة من النقطتين على الخريطة — تقدر تعدّلها."
                    : "لو محددتش النقطتين، اكتب المسافة بنفسك."
                }
              >
                <input
                  id="rv-distanceKm"
                  className={(errors.distanceKm ? INPUT_BAD : INPUT) + " [direction:ltr] text-right"}
                  type="number"
                  inputMode="decimal"
                  min="0.1"
                  max="2000"
                  step="0.1"
                  placeholder="25"
                  value={form.distanceKm}
                  onChange={set("distanceKm")}
                />
              </Field>
            </div>
          </div>
        </section>
        </div>

        <div className="grid gap-4">
        {/* ----- تفاصيل النقلة ----- */}
        <section className={CARD}>
          <div className="p-4">
            <CardHead icon="box" title="تفاصيل النقلة" />

            <Field
              id="rv-scheduledAt"
              label="ميعاد النقل"
              required
              error={errors.scheduledAt}
              hint={form.scheduledAt ? readWhen(form.scheduledAt) : ""}
            >
              <input
                id="rv-scheduledAt"
                className={(errors.scheduledAt ? INPUT_BAD : INPUT) + " [direction:ltr] text-right"}
                type="datetime-local"
                value={form.scheduledAt}
                onChange={set("scheduledAt")}
              />
            </Field>

            <Field
              id="rv-cargoDescription"
              label="إيه اللي هيتنقل؟"
              required
              error={errors.cargoDescription}
              hint="اكتب الحاجات وعددها — بيساعد المندوب يجهّز"
            >
              <textarea
                id="rv-cargoDescription"
                rows={3}
                maxLength={300}
                className={
                  (errors.cargoDescription ? INPUT_BAD : INPUT) +
                  " h-auto min-h-[76px] py-2"
                }
                placeholder="مثال: غسالة + كرتونتين هدوم"
                value={form.cargoDescription}
                onChange={set("cargoDescription")}
              />
            </Field>
          </div>
        </section>

        {/* ----- بيانات التواصل ----- */}
        <section className={CARD}>
          <div className="p-4">
            <CardHead icon="user" title="بياناتك" />

            <Field id="rv-contactName" label="الاسم" required error={errors.contactName}>
              <input
                id="rv-contactName"
                className={errors.contactName ? INPUT_BAD : INPUT}
                type="text"
                maxLength={80}
                placeholder="اسمك بالكامل"
                value={form.contactName}
                onChange={set("contactName")}
                autoComplete="name"
              />
            </Field>

            <Field
              id="rv-contactPhone"
              label="رقم الموبايل"
              required
              error={errors.contactPhone}
              hint="المندوب هيكلمك عليه"
            >
              <input
                id="rv-contactPhone"
                className={(errors.contactPhone ? INPUT_BAD : INPUT) + " [direction:ltr] text-right"}
                type="tel"
                dir="ltr"
                inputMode="tel"
                placeholder="01xxxxxxxxx"
                value={form.contactPhone}
                onChange={set("contactPhone")}
                autoComplete="tel"
              />
            </Field>
          </div>
        </section>

        {/* ----- السعر والإرسال ----- */}
        <section className={CARD}>
          <div className="p-4">
            <div className="flex items-center justify-between gap-2 rounded-btn bg-warning-soft px-3 py-2.5 text-navy">
              <span className="flex items-center gap-1 text-xs font-medium">
                <Icon name="cash" size={15} />
                السعر التقديري
              </span>
              <span className="text-base font-bold">
                {price == null ? "—" : money(price)}
              </span>
            </div>

            <p className="mt-2 text-xs leading-[1.8] text-muted">
              السعر تقديري وبيتحسب على المسافة ونوع العربية، والمناديب هتشوفه
              مع الطلب. مفيش دفع هنا.
            </p>

            {serverError && (
              <div className="mt-3 flex items-start gap-2 rounded-btn bg-danger-soft px-3 py-2 text-xs text-danger">
                <Icon name="alert" size={14} className="mt-[2px] shrink-0" />
                <span>{serverError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={sending}
              className="btn btn-masar-primary btn-touch mt-3 w-full"
            >
              <Icon name="truck" size={17} />
              {sending ? "بيتبعت..." : "اطلب العربية"}
            </button>
          </div>
        </section>
        </div>
      </form>
    </div>
  );
}
