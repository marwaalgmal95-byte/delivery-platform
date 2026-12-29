<div dir="rtl">

# نظام تصميم «مسار»

كل الألوان والخطوط والمكونات موجودة في الملفات المشتركة ومتحمّلة في كل الصفحات. استخدموها، وماتكتبوش أكواد ألوان جوه الصفحات.

| الملف | فيه إيه |
|---|---|
| `client/src/shared/masar-theme.css` | ألوان وخطوط «مسار» في Tailwind، والكلاسات الجاهزة |
| `client/src/shared/statusColors.js` | لون واسم كل حالة |
| `client/src/shared/StatusBadge.jsx` | شارة الحالة |
| `client/src/shared/MasarMap.jsx` | الخريطة، فاتحة وداكنة |
| `client/src/shared/format.js` | الفلوس والتواريخ |

المشروع شغال بـTailwind CSS v4 (من غير Bootstrap). أيقونات Bootstrap Icons وChart.js وLeaflet متثبتين. بعد سحب develop شغّلوا `npm run install:all`.

## الألوان

| الاستخدام | الكلاس | فاتح | داكن (العمليات) |
|---|---|---|---|
| الخلفية | `bg-page` | `#F4F6F9` | `#13171F` |
| البطاقات | `bg-card` | `#FFFFFF` | `#1B202B` |
| الحدود | `border-line` | `#E2E8F0` | `#2D3748` |
| النص الأساسي | `text-ink` | `#1E293B` | `#F8FAFC` |
| النص الثانوي | `text-muted` | `#64748B` | `#94A3B8` |
| الهوية والقائمة الجانبية | `bg-navy` | `#1E2530` | `#1E2530` |
| الأزرار الأساسية | `bg-primary` | `#2596BE` | `#2596BE` |

وكمان `success` و`warning` و`danger` و`info` و`purple`، وكل واحد ليه نسخة ناعمة زي `bg-success-soft`.

الوضع الداكن بيشتغل لوحده في أي صفحة تحت `/ops`، والألوان اللي فوق بتتبدّل لوحدها. `dark:` للحالات الخاصة بس.

الصفحة من اليمين للشمال، فاستخدموا `ms-` و`me-` و`ps-` و`pe-` و`text-start` بدل `ml-` و`mr-` و`text-left`.

## حالات الطلب

| الحالة | الاسم | اللون | خلفية الشارة |
|---|---|---|---|
| `CREATED` | جديد | `#F59E0B` | `#FEF3C7` |
| `ASSIGNED` | مع المندوب | `#8B5CF6` | `#EDE9FE` |
| `IN_DELIVERY` | في الطريق | `#2596BE` | `#E0F2FE` |
| `DELIVERED` | اتسلّم | `#10B981` | `#D1FAE5` |
| `DELAYED` | متأخر | `#EF4444` | `#FEE2E2` |
| `RETURNED` | مرتجع | `#64748B` | `#CBD5E1` |
| `CANCELLED` | ملغي | `#CBD5E1` | `#F1F5F9` |

كلام الشارة غامق من نفس اللون، لأن الأبيض على الأصفر والأخضر مش مقروء.

## الخطوط

الخط Cairo، ومتحمّل مع المشروع من غير Google Fonts.

| العنصر | الحجم | الوزن | الكود |
|---|---|---|---|
| عنوان الصفحة | 24 | 700 | `h1` |
| عنوان القسم | 18 | 600 | `h2` |
| رقم إحصائي | 28 | 800 | `.masar-kpi` |
| نص وجداول | 14 | 400 | الافتراضي |
| نص فرعي | 12 | 500 | `.masar-meta` |

## المكونات

</div>

```jsx
<div className="card p-4">…</div>
<button className="btn btn-masar-primary">طلب جديد</button>
<button className="btn btn-masar-outline">انسخ اللينك</button>
<button className="btn btn-masar-primary btn-touch w-full">اقبل الطلب</button>   {/* 48px, courier app */}
<table className="table">…</table>
<input className="input" />   <label className="label">الاسم</label>
<div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">…</div>
<StatusBadge status={order.status} />
<i className="bi bi-geo-alt" aria-hidden="true" />

<MasarMap dark markers={[
  { id: 'c1', lat: 30.05, lng: 31.24, kind: 'available', label: 'أحمد' },  // green
  { id: 'c2', lat: 30.06, lng: 31.22, kind: 'moving' },                   // blue, pulses
  { id: 'o1', lat: 30.09, lng: 31.32, kind: 'late' },                      // red, pulses
]} />
```

<div dir="rtl">

## شكل كل شاشة

الأسماء والأرقام في الصور للعرض بس.

- [لوحة التاجر](design/merchant.png)
- [تطبيق المندوب](design/courier.png)
- [تتبع العميل](design/customer.png)
- [غرفة العمليات](design/operations.png)

## المطلوب في كل صفحة

- **حسين (التاجر):** بعد اختيار الموقع على الخريطة، `api.quoteOrder(location)` ترجّع `deliveryFee`. اعرضها في خانة للقراءة فقط فوق زرار «إرسال وتوزيع تلقائي للمندوب».
- **سلمى (المندوب):** لو `order.dispatch.respondBy` فيها وقت، اعرضي شريط تنازلي لحد الوقت ده وزرار `api.confirmOrder(id)`، ومعاهم صوت تنبيه خفيف. المهلة كلها في `meta.dispatch.acceptSeconds`. المتصفح مش بيشغّل صوت غير بعد أول ضغطة من المندوب.
- **مؤمن (العميل):** «آخر تحديث: قبل X ثوانٍ»، والصفحة تتحدّث كل 30 ثانية. الخريطة فاتحة.
- **ندى (العمليات):** `<MasarMap dark />`، ورسم خطي للتوصيل بالساعة، ورسم حلقي لحالات الطلبات بألوان `STATUS_COLORS`. الرسمين بـChart.js.

</div>
