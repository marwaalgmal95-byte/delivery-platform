<div dir="rtl">

# الباك إند للفريق

السيرفر منشور وشغال، فمحدش محتاج يشغّله عنده.

## الطريقة الأسهل: الصفحة عندك، والسيرفر أونلاين

</div>

```bash
git checkout develop
git pull
npm run install:all
npm run dev:web:live
```

<div dir="rtl">

افتح `http://localhost:5173`. أول طلب ممكن ياخد لحد دقيقة، لأن السيرفر المجاني بينام.

البيانات هنا مشتركة بين الفريق كله، فأي طلب تعمله هيظهر للباقي.

## لو عايز السيرفر على جهازك

محتاج Node.js 20 أو أحدث. من غير أي إعدادات، البيانات بتبقى في الذاكرة وترجع لأصلها مع كل تشغيل.

</div>

```bash
npm run install:all
npm run dev:api    # http://localhost:4000/api
npm run dev:web    # http://localhost:5173
```

<div dir="rtl">

## اللينكات

| الحاجة | اللينك |
|---|---|
| السيرفر | `https://delivery-api-bwsz.onrender.com/api` |
| فحص سريع | [/health](https://delivery-api-bwsz.onrender.com/api/health) |
| كل الدوال والحقول | [API.md](API.md) |
| الدوال الجاهزة في React | `client/src/shared/api.js` |
| Postman | `postman/delivery-platform.postman_collection.json` |

## حسابات التجربة

كلمة السر للكل: `Demo@1234`

| المحافظة | الكود | التاجر | المناديب |
|---|---|---|---|
| القاهرة | `CAIRO` | `merchant1`، `merchant2`، `merchant7`، `merchant8` | `courier1`، `courier2`، `courier3`، `courier12` |
| الإسكندرية | `ALEXANDRIA` | `merchant3`، `merchant9`، `merchant10`، `merchant11` | `courier4`، `courier5`، `courier13`، `courier14` |
| بورسعيد | `PORT_SAID` | `merchant4`، `merchant12`، `merchant13`، `merchant14` | `courier6`، `courier7`، `courier15`، `courier16` |
| الشرقية | `SHARQIA` | `merchant5`، `merchant15`، `merchant16`، `merchant17` | `courier8`، `courier9`، `courier17`، `courier18` |
| الأقصر | `LUXOR` | `merchant6`، `merchant18`، `merchant19`، `merchant20` | `courier10`، `courier11`، `courier19`، `courier20` |

بعد كل اسم اكتب `@demo.local`. حساب العمليات: `admin@demo.local`.

الطلبات من `ord-1001` لـ`ord-1060`، وفيها كل الحالات. تتبع أي طلب منهم: `/track/ord-1006`.

## قواعد المحافظات

- المندوب بيشوف ويقبل طلبات محافظته بس.
- الطلب بياخد محافظة التاجر، في `order.governorate`.
- تسجيل التاجر والمندوب لازم فيه `governorate`. القايمة الجاهزة في `client/src/shared/governorates.js`.
- المندوب لازم يبعت موقعه الأول (`sendLocation`) علشان التوزيع التلقائي يختاره.

</div>
