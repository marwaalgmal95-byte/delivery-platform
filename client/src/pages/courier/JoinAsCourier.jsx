/* ============================================================
   JoinAsCourier.jsx — صفحة «انضم كمندوب»
   ------------------------------------------------------------
   بقت بتقدّم الطلب فعلًا على سيرفر الفريق:
   POST https://delivery-api-bwsz.onrender.com/api/courier-applications

   - الحقول اللي السيرفر بياخدها: name, email, password, phone,
     phoneAlt?, governorate, city?, vehicleType, experienceYears?.
   - قايمة المحافظات بتتجاب من GET /meta (عامة، مش محتاجة تسجيل دخول)،
     ولو السيرفر مش راضي، بنستخدم القايمة الثابتة اللي تحت.
   - تحقق قبل الإرسال + رسائل خطأ تحت كل حقل، وأخطاء السيرفر
     (VALIDATION_ERROR / EMAIL_TAKEN) بتظهر على الحقول نفسها.
   - الزرار بيقفل وبيبقى «بيتبعت...» لحد ما الرد يرجع، وبعد النجاح
     الفورم بيتشال وبيظهر كارت تأكيد — فمستحيل يتبعت مرتين.

   نفس نظام تصميم مسار: كروت rounded-card، حدود masar-light-border،
   خط Cairo، عربي RTL، وTailwind بس من غير أي مكتبة زيادة.
   الملف مقسوم 4 أجزاء: الأدوات، الأيقونات، القطع الصغيرة، والصفحة.
   ============================================================ */

import { useEffect, useState } from "react";
import { api } from "../../shared/api.js";
import { GOVERNORATES } from "../../shared/governorates.js";

/* شكل الكارت والحقل في نظام مسار — نفس الشاشتين التانيين */
const CARD = "rounded-card border border-line bg-card shadow-card";
const INPUT =
  "h-10 w-full rounded-btn border border-line bg-page px-3 py-1.5 text-sm outline-none transition-shadow focus:border-primary focus:ring-[3px] focus:ring-info-soft";
const INPUT_BAD =
  "h-10 w-full rounded-btn border border-danger bg-card px-3 py-1.5 text-sm outline-none transition-shadow focus:ring-[3px] focus:ring-danger-soft";

/* أنواع المركبات المسموحة في السيرفر */
const VEHICLES = [
  { id: "motorcycle", label: "دراجة نارية" },
  { id: "car", label: "سيارة" },
  { id: "bicycle", label: "دراجة هوائية" },
  { id: "quarter_truck", label: "ربع نقل" },
  { id: "half_truck", label: "نص نقل" },
];


const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[0-9]{8,15}$/;

/* ---------- 1) الأيقونات ---------- */
const icons = {
  chevronRight: <path d="M9 18l6-6-6-6" />,
  chevronDown: <path d="M6 9l6 6 6-6" />,
  check: <path d="M20 6 9 17l-5-5" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  moon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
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
  shield: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
  alert: (
    <>
      <path d="M12 3 2 20h20z" />
      <path d="M12 9v5M12 17h.01" />
    </>
  ),
  refresh: (
    <>
      <path d="M21 12a9 9 0 1 1-3.2-6.9" />
      <path d="M21 3v5h-5" />
    </>
  ),
  mail: (
    <>
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="m3 6 9 7 9-7" />
    </>
  ),
  lock: (
    <>
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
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

/* ---------- 2) قطع صغيرة ---------- */

/* سطر واحد من الفورم: ليبل + الحقل + رسالة الخطأ */
function Field({ id, label, required, error, hint, children }) {
  return (
    <div className="mb-3 last:mb-0">
      <label
        className="mb-1.5 inline-block text-xs font-medium text-muted"
        htmlFor={id}
      >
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

/* ---------- 3) الصفحة ---------- */
export default function JoinAsCourier() {
  /* بيانات الفورم كلها في كائن واحد */
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    phoneAlt: "",
    password: "",
    confirm: "",
    vehicleType: "motorcycle",
    governorate: "CAIRO",
    city: "",
    experienceYears: "",
    terms: false,
  });

  const [governorates, setGovernorates] = useState(GOVERNORATES);
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [serverError, setServerError] = useState("");
  const [sentTo, setSentTo] = useState("");

  /* الوضع الداكن: بيتقرا من localStorage أول مرة، وبيتخزن مع كل تبديل،
     فالريفريش مش بيرجّعه فاتح تاني. */
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem("masar-theme") === "dark";
    } catch {
      return false;
    }
  });

  /* الوضع الداكن بميكانيزم التيم: data-theme على <html>،
     ومتأجّل فريم لأن App.jsx بيحطه في effect الأب. */
  useEffect(() => {
    try {
      localStorage.setItem("masar-theme", dark ? "dark" : "light");
    } catch {}

    const frame = requestAnimationFrame(() => {
      document.documentElement.dataset.theme = dark ? "dark" : "light";
    });

    return () => cancelAnimationFrame(frame);
  }, [dark]);

  const themeBtn = (
    <button
      type="button"
      onClick={() => setDark((v) => !v)}
      aria-label={dark ? "الوضع الفاتح" : "الوضع الداكن"}
      aria-pressed={dark}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
    >
      <Icon name={dark ? "sun" : "moon"} size={16} />
    </button>
  );

  /* المحافظات من السيرفر (اختياري — لو فشل بنكمل بالقايمة الثابتة) */
  useEffect(() => {
    let alive = true;

    api
      .meta()
      .then((data) => {
        if (alive && Array.isArray(data?.governorates) && data.governorates.length) {
          setGovernorates(data.governorates);
        }
      })
      .catch(() => {});

    return () => {
      alive = false;
    };
  }, []);

  /* تحديث قيمة واحدة في الفورم */
  const set = (key) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  /* ===== التحقق قبل الإرسال ===== */
  function validate() {
    const e = {};

    if (form.name.trim().length < 3) e.name = "اكتب الاسم بالكامل (٣ حروف على الأقل).";

    if (!form.email.trim()) e.email = "الإيميل مطلوب.";
    else if (!EMAIL_RE.test(form.email.trim())) e.email = "صيغة الإيميل مش صح.";

    const phone = form.phone.replace(/\s/g, "");
    if (!phone) e.phone = "رقم الموبايل مطلوب.";
    else if (!PHONE_RE.test(phone)) e.phone = "الرقم لازم يكون أرقام بس (٨–١٥ رقم).";

    const alt = form.phoneAlt.replace(/\s/g, "");
    if (alt && !PHONE_RE.test(alt)) e.phoneAlt = "الرقم البديل لازم أرقام بس (٨–١٥ رقم).";

    if (!form.password) e.password = "كلمة السر مطلوبة.";
    else if (form.password.length < 8) e.password = "كلمة السر ٨ حروف على الأقل.";

    if (form.confirm !== form.password) e.confirm = "كلمتين السر مش زي بعض.";

    if (!form.governorate) e.governorate = "اختار المحافظة.";
    if (!form.vehicleType) e.vehicleType = "اختار نوع المركبة.";

    if (form.experienceYears !== "") {
      const years = Number(form.experienceYears);
      if (!Number.isInteger(years) || years < 0 || years > 50) {
        e.experienceYears = "سنين الخبرة رقم صحيح من ٠ لـ٥٠.";
      }
    }

    if (!form.terms) e.terms = "لازم توافق على الشروط الأول.";

    return e;
  }

  /* ===== الإرسال ===== */
  async function handleSubmit(event) {
    event.preventDefault();
    if (sending || sentTo) return; // منع الإرسال مرتين

    setServerError("");
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    /* بنبعت الحقول الاختيارية بس لو فيها قيمة */
    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      password: form.password,
      phone: form.phone.replace(/\s/g, ""),
      governorate: form.governorate,
      vehicleType: form.vehicleType,
    };
    if (form.phoneAlt.trim()) payload.phoneAlt = form.phoneAlt.replace(/\s/g, "");
    if (form.city.trim()) payload.city = form.city.trim();
    if (form.experienceYears !== "") payload.experienceYears = Number(form.experienceYears);

    setSending(true);

    try {
      await api.applyAsCourier(payload);

      /* نجاح: بنقفل الفورم ونعرض كارت تأكيد */
      setSentTo(form.email.trim());
    } catch (e) {
      /* api.js بيرمي Error فيه code وdetails من السيرفر */
      if (e.code === "VALIDATION_ERROR" && e.details) {
        const mapped = {};
        Object.keys(e.details).forEach((key) => {
          mapped[key] = "السيرفر مش قابلة القيمة دي — راجعها.";
        });
        if (mapped.confirm) delete mapped.confirm;
        setErrors(mapped);
        setServerError("في حقول محتاجة مراجعة، شوفي تحت كل حقل.");
      } else if (e.code === "EMAIL_TAKEN") {
        setErrors({ email: "الإيميل ده متسجل قبل كده — جرّب إيميل تاني." });
      } else if (e.status) {
        setServerError("السيرفر رفض الطلب. جرّب تاني بعد شوية.");
      } else {
        setServerError("مفيش اتصال بالسيرفر — اتأكد من النت وجرّب تاني.");
      }
    } finally {
      setSending(false);
    }
  }

  /* شاشة النجاح */
  if (sentTo) {
    return (
      <div
        className="flex min-h-screen flex-col bg-page text-ink"
      >
        <header className="sticky top-0 z-20 w-full rounded-b-card bg-navy text-white">
          <div className="flex items-center gap-2 px-3 py-2 md:px-6">
            <span className="h-8 w-8 shrink-0" aria-hidden="true" />
            <h1 className="grow text-center text-2xl font-bold">انضم كمندوب</h1>
            {themeBtn}
          </div>
        </header>

        <main className="flex grow items-start justify-center px-3 py-6 md:px-6">
          <section className={CARD + " w-full max-w-[560px] p-5 text-center"}>
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-success-soft text-success">
              <Icon name="check" size={24} />
            </div>

            <h2 className="text-lg font-bold">تم إرسال طلبك ✅</h2>
            <p className="mt-1 text-xs text-muted">
              وصلنا طلبك على <b className="text-primary">{sentTo}</b> — هنراجعه
              ونكلمك على نفس الرقم خلال ٤٨ ساعة.
            </p>

            <div className="mt-4 rounded-btn bg-page px-3 py-2 text-xs text-muted">
              متبعتش الطلب تاني — كل إيميل بيتقبل مرة واحدة.
            </div>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div
      className="flex min-h-screen flex-col bg-page text-ink pb-6"
    >
      {/* ===== الهيدر: زرار رجوع يمين، العنوان في النص، زرار الوضع الداكن شمال ===== */}
      <header className="sticky top-0 z-20 w-full rounded-b-card bg-navy text-white">
        <div className="flex items-center gap-2 px-3 py-2 md:px-6">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
            aria-label="رجوع"
          >
            <Icon name="chevronRight" size={18} />
          </button>

          <h1 className="grow text-center text-2xl font-bold">انضم كمندوب</h1>

          {themeBtn}
        </div>
      </header>

      {/* ===== المحتوى: عمود على الموبايل، عمودين من 1024 ===== */}
      <main className="w-full px-3 py-4 md:px-6">
        {/* الفورم كله في <form> واحدة عشان Enter كمان يبعت */}
        <form className="grid gap-4 lg:grid-cols-2" onSubmit={handleSubmit} noValidate>
          {/* ----- المقدمة ----- */}
          <div className="lg:col-span-2">
            <section className={CARD}>
              <div className="p-4">
                <h2 className="mb-2 text-lg font-semibold">كن مندوب مسار</h2>
                <p className="max-w-[68ch] text-[13px] leading-[1.8] text-muted">
                  وصّل طلبات في منطقتك واكسب في الوقت اللي يناسبك. املأ البيانات
                  وهنكلمك على نفس الرقم خلال ٤٨ ساعة.
                </p>
              </div>
            </section>
          </div>

          {/* ----- العمود الأول: البيانات والمركبة ----- */}
          <div className="flex flex-col gap-4">
            <section className={CARD}>
              <div className="p-4">
                <CardHead icon="user" title="البيانات الشخصية" />

                <Field id="name" label="الاسم بالكامل" required error={errors.name}>
                  <input
                    id="name"
                    className={errors.name ? INPUT_BAD : INPUT}
                    type="text"
                    placeholder="زي ما هو مكتوب في البطاقة"
                    value={form.name}
                    onChange={set("name")}
                    autoComplete="name"
                  />
                </Field>

                <Field
                  id="email"
                  label="الإيميل"
                  required
                  error={errors.email}
                  hint="هو اللي هتسجل بيه دخولك بعد القبول"
                >
                  <input
                    id="email"
                    className={(errors.email ? INPUT_BAD : INPUT) + " [direction:ltr] text-right"}
                    type="email"
                    dir="ltr"
                    placeholder="name@example.com"
                    value={form.email}
                    onChange={set("email")}
                    autoComplete="email"
                  />
                </Field>

                <Field id="phone" label="رقم الموبايل" required error={errors.phone}>
                  <input
                    id="phone"
                    className={(errors.phone ? INPUT_BAD : INPUT) + " [direction:ltr] text-right"}
                    type="tel"
                    dir="ltr"
                    inputMode="tel"
                    placeholder="01xxxxxxxxx"
                    value={form.phone}
                    onChange={set("phone")}
                    autoComplete="tel"
                  />
                </Field>

                <Field
                  id="phoneAlt"
                  label="رقم بديل (اختياري)"
                  error={errors.phoneAlt}
                  hint="لو الموبايل مقفول وقت الاتصال"
                >
                  <input
                    id="phoneAlt"
                    className={(errors.phoneAlt ? INPUT_BAD : INPUT) + " [direction:ltr] text-right"}
                    type="tel"
                    dir="ltr"
                    inputMode="tel"
                    placeholder="01xxxxxxxxx"
                    value={form.phoneAlt}
                    onChange={set("phoneAlt")}
                  />
                </Field>

                <Field
                  id="password"
                  label="كلمة السر"
                  required
                  error={errors.password}
                  hint="٨ حروف على الأقل"
                >
                  <input
                    id="password"
                    className={errors.password ? INPUT_BAD : INPUT}
                    type="password"
                    placeholder="••••••••"
                    value={form.password}
                    onChange={set("password")}
                    autoComplete="new-password"
                  />
                </Field>

                <Field id="confirm" label="تأكيد كلمة السر" required error={errors.confirm}>
                  <input
                    id="confirm"
                    className={errors.confirm ? INPUT_BAD : INPUT}
                    type="password"
                    placeholder="••••••••"
                    value={form.confirm}
                    onChange={set("confirm")}
                    autoComplete="new-password"
                  />
                </Field>
              </div>
            </section>

            <section className={CARD}>
              <div className="p-4">
                <CardHead icon="truck" title="المركبة ومنطقة العمل" />

                <div className="mb-3">
                  <span className="mb-1.5 block text-xs font-medium text-muted">
                    نوع المركبة <span className="text-danger">*</span>
                  </span>

                  {/* أزرار مجموعة: كل زرار جواه input مخفي، والمختار بيتلوّن */}
                  <div className="flex flex-wrap gap-2" role="group" aria-label="نوع المركبة">
                    {VEHICLES.map((v) => (
                      <span key={v.id} className="grow basis-[calc(50%-0.5rem)] sm:basis-[calc(33.33%-0.5rem)]">
                        <input
                          type="radio"
                          name="vehicleType"
                          id={"vehicle-" + v.id}
                          className="peer sr-only"
                          checked={form.vehicleType === v.id}
                          onChange={() => set("vehicleType")({ target: { value: v.id } })}
                        />
                        <label
                          htmlFor={"vehicle-" + v.id}
                          className="flex cursor-pointer items-center justify-center rounded-btn border border-line bg-card px-2 py-2 text-center text-xs font-semibold text-muted transition-colors hover:border-primary hover:text-primary peer-checked:border-primary peer-checked:bg-primary peer-checked:text-white"
                        >
                          {v.label}
                        </label>
                      </span>
                    ))}
                  </div>

                  {errors.vehicleType && (
                    <p className="mt-1 flex items-center gap-1 text-xs font-medium text-danger">
                      <Icon name="alert" size={11} />
                      {errors.vehicleType}
                    </p>
                  )}
                </div>

                <Field id="governorate" label="المحافظة" required error={errors.governorate}>
                  <div className="relative">
                    <select
                      id="governorate"
                      className={(errors.governorate ? INPUT_BAD : INPUT) + " appearance-none pe-9"}
                      value={form.governorate}
                      onChange={set("governorate")}
                    >
                      {governorates.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                    <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-muted">
                      <Icon name="chevronDown" size={16} />
                    </span>
                  </div>
                </Field>

                <Field
                  id="city"
                  label="المدينة / المنطقة (اختياري)"
                  error={errors.city}
                  hint="بتساعدنا نوزّع الطلبات القريبة منك"
                >
                  <input
                    id="city"
                    className={errors.city ? INPUT_BAD : INPUT}
                    type="text"
                    placeholder="مثال: مدينة نصر"
                    value={form.city}
                    onChange={set("city")}
                  />
                </Field>

                <Field
                  id="experienceYears"
                  label="سنين الخبرة (اختياري)"
                  error={errors.experienceYears}
                >
                  <input
                    id="experienceYears"
                    className={errors.experienceYears ? INPUT_BAD : INPUT}
                    type="number"
                    min="0"
                    max="50"
                    placeholder="0"
                    value={form.experienceYears}
                    onChange={set("experienceYears")}
                  />
                </Field>
              </div>
            </section>
          </div>

          {/* ----- العمود الثاني: الشروط والإرسال ----- */}
          <div className="flex flex-col gap-4">
            <section className={CARD}>
              <div className="p-4">
                <CardHead icon="shield" title="قبل ما تبعت" />

                <ul className="flex flex-col gap-2 text-[13px] leading-[1.7] text-muted">
                  <li className="flex gap-2">
                    <Icon name="check" size={14} className="mt-[3px] shrink-0 text-success" />
                    لازم تكون معاك بطاقة رقم قومي ورخصة (للدراجة النارية والسيارة) —
                    هنطلب صورهم بعد القبول.
                  </li>
                  <li className="flex gap-2">
                    <Icon name="check" size={14} className="mt-[3px] shrink-0 text-success" />
                    الشغل في محافظة واحدة بس، والطلبات بتوصلك حسب محافظتك.
                  </li>
                  <li className="flex gap-2">
                    <Icon name="check" size={14} className="mt-[3px] shrink-0 text-success" />
                    الإيميل اللي فوق هو حسابك بعد القبول، فخليه إيميل بتستخدمه.
                  </li>
                </ul>
              </div>
            </section>

            <section className={CARD}>
              <div className="p-4">
                <div className="flex items-start gap-2">
                  <input
                    id="terms"
                    type="checkbox"
                    className="peer sr-only"
                    checked={form.terms}
                    onChange={set("terms")}
                  />

                  {/* المربع فاضي، والعلامة بتبان لما الخلفية تبقى لون مسار */}
                  <label
                    htmlFor="terms"
                    className="mt-[2px] grid h-4 w-4 shrink-0 cursor-pointer place-items-center rounded-[4px] border border-line bg-card text-white transition-colors peer-checked:border-primary peer-checked:bg-primary peer-focus-visible:ring-[3px] peer-focus-visible:ring-info-soft"
                  >
                    <Icon name="check" size={11} />
                  </label>

                  <label htmlFor="terms" className="cursor-pointer text-sm leading-[1.6]">
                    أوافق على{" "}
                    <a href="#terms" className="text-primary hover:underline">
                      شروط وأحكام مسار
                    </a>{" "}
                    وسياسة الخصوصية، وعلى إن البيانات اللي فوق صحيحة.
                  </label>
                </div>

                {errors.terms && (
                  <p className="mt-2 flex items-center gap-1 text-xs font-medium text-danger">
                    <Icon name="alert" size={11} />
                    {errors.terms}
                  </p>
                )}
              </div>
            </section>

            {/* رسالة خطأ عامة من السيرفر */}
            {serverError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-btn bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
              >
                <Icon name="alert" size={14} className="mt-[2px] shrink-0" />
                <span className="grow">{serverError}</span>
                <button
                  type="button"
                  onClick={() => setServerError("")}
                  aria-label="إغلاق"
                  className="shrink-0 opacity-70 hover:opacity-100"
                >
                  ✕
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={sending}
              className="flex w-full items-center justify-center gap-2 rounded-btn border border-transparent bg-primary px-[14px] py-[11px] text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-70"
            >
              {sending ? (
                <>
                  <Icon name="refresh" size={15} className="animate-spin" />
                  بيتبعت...
                </>
              ) : (
                <>
                  <Icon name="check" size={15} />
                  إرسال الطلب
                </>
              )}
            </button>

            <p className="text-center text-xs text-muted">
              هنراجع بياناتك ونكلمك على نفس الرقم خلال ٤٨ ساعة.
            </p>
          </div>
        </form>
      </main>
    </div>
  );
}
