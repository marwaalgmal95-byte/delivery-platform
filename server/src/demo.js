// Demo data for local dev, tests and the shared Atlas cluster: five Egyptian governorates.
// All people, shops and phone numbers are invented; map points are approximate.
// Non-destructive: inserts what is missing and moves records from before the governorates into them.
import { hashPassword } from './auth.js';
import { config } from './config.js';
import { planById } from './constants.js';
import { quoteDelivery } from './dispatch.js';
import { governorateById } from './governorates.js';
import { postOrder } from './ledger.js';

export const DEMO_PASSWORD = 'Demo@1234';

const now = () => new Date().toISOString();
const addDays = (d) => new Date(Date.now() + d * 86400000).toISOString();
const minutesAgo = (m) => new Date(Date.now() - m * 60000).toISOString();
const round2 = (n) => Math.round(n * 100) / 100;
const at = (lat, lng) => ({ lat, lng });

const MERCHANTS = [
  { id: 'm1', governorate: 'CAIRO', name: 'مطعم النور', phone: '01000000001', address: 'شارع طلعت حرب، وسط البلد', location: at(30.047, 31.239), returnPolicyAccepted: true, plan: 'GROWTH' },
  { id: 'm2', governorate: 'CAIRO', name: 'جرين ماركت', phone: '01000000002', address: 'شارع عباس العقاد، مدينة نصر', location: at(30.0626, 31.337), returnPolicyAccepted: false, plan: 'STARTER' },
  { id: 'm3', governorate: 'ALEXANDRIA', name: 'أسماك البحر', phone: '01000000003', address: 'محطة الرمل', location: at(31.201, 29.901), returnPolicyAccepted: true, plan: 'BUSINESS' },
  { id: 'm4', governorate: 'PORT_SAID', name: 'صيدلية القناة', phone: '01000000004', address: 'شارع الجمهورية، حي الشرق', location: at(31.262, 32.306), returnPolicyAccepted: false, plan: 'GROWTH' },
  { id: 'm5', governorate: 'SHARQIA', name: 'حلويات الشرقية', phone: '01000000005', address: 'ميدان عرابي، الزقازيق', location: at(30.585, 31.501), returnPolicyAccepted: true, plan: 'STARTER' },
  { id: 'm6', governorate: 'LUXOR', name: 'هدايا طيبة', phone: '01000000006', address: 'شارع المحطة', location: at(25.699, 32.644), returnPolicyAccepted: true, plan: 'GROWTH' },
];
// [merchant, name, price, stock (null = not counted), category]
const PRODUCTS = [
  ['m1', 'وجبة فراخ مشوية', 120, null, 'وجبات'], ['m1', 'ساندوتش شاورما', 65, null, 'ساندوتشات'], ['m1', 'بيتزا وسط', 140, null, 'بيتزا'], ['m1', 'عصير فريش', 35, 40, 'مشروبات'],
  ['m2', 'سلة خضار', 90, 25, 'خضار'], ['m2', 'كيلو تفاح', 60, 50, 'فاكهة'], ['m2', 'لبن 1 لتر', 45, 30, 'ألبان'],
  ['m3', 'سمك بلطي مشوي', 160, null, 'مشويات'], ['m3', 'جمبري مقلي', 280, 12, 'مقليات'], ['m4', 'كمامات 50 قطعة', 75, 100, 'مستلزمات'], ['m4', 'ترمومتر ديجيتال', 130, 15, 'أجهزة'],
  ['m5', 'كيلو بسبوسة', 110, 20, 'حلويات'], ['m5', 'علبة كنافة', 150, 10, 'حلويات'], ['m6', 'تمثال صغير', 200, 8, 'هدايا'], ['m6', 'بردية ملونة', 85, 35, 'هدايا'],
].map(([merchantId, name, price, stock, category], i) => ({ id: `prd-${i + 1}`, merchantId, name, price, stock, category, active: true }));
const COURIERS = [
  { id: 'c1', governorate: 'CAIRO', name: 'أحمد علي', status: 'AVAILABLE', vehicleType: 'motorcycle', location: at(30.05, 31.245) },
  { id: 'c2', governorate: 'CAIRO', name: 'عمر صالح', status: 'AVAILABLE', vehicleType: 'car', location: at(30.06, 31.33) },
  { id: 'c3', governorate: 'CAIRO', name: 'خالد حسن', status: 'OFFLINE', vehicleType: 'quarter_truck', location: at(30.03, 31.23) },
  { id: 'c4', governorate: 'ALEXANDRIA', name: 'محمود السيد', status: 'AVAILABLE', vehicleType: 'motorcycle', location: at(31.205, 29.91) },
  { id: 'c5', governorate: 'ALEXANDRIA', name: 'كريم فؤاد', status: 'BUSY', vehicleType: 'motorcycle', location: at(31.21, 29.935) },
  { id: 'c6', governorate: 'PORT_SAID', name: 'هاني جمال', status: 'AVAILABLE', vehicleType: 'bicycle', location: at(31.264, 32.3) },
  { id: 'c7', governorate: 'PORT_SAID', name: 'مصطفى رمزي', status: 'BUSY', vehicleType: 'motorcycle', location: at(31.262, 32.305) },
  { id: 'c8', governorate: 'SHARQIA', name: 'ياسر عبد الله', status: 'AVAILABLE', vehicleType: 'motorcycle', location: at(30.588, 31.498) },
  { id: 'c9', governorate: 'SHARQIA', name: 'إسلام نجيب', status: 'BUSY', vehicleType: 'car', location: at(30.5, 31.53) },
  { id: 'c10', governorate: 'LUXOR', name: 'حسن الطيب', status: 'AVAILABLE', vehicleType: 'motorcycle', location: at(25.695, 32.64) },
  { id: 'c11', governorate: 'LUXOR', name: 'علي منصور', status: 'BUSY', vehicleType: 'motorcycle', location: at(25.71, 32.65) },
].map((c, i) => ({ ...c, phone: `011000000${String(i + 1).padStart(2, '0')}` }));
const USERS = [
  { id: 'u-admin', email: 'admin@demo.local', name: 'غرفة العمليات', role: 'admin' },
  ...MERCHANTS.map((m, i) => ({ id: `u-${m.id}`, email: `merchant${i + 1}@demo.local`, name: m.name, role: 'merchant', merchantId: m.id })),
  ...COURIERS.map((c, i) => ({ id: `u-${c.id}`, email: `courier${i + 1}@demo.local`, name: c.name, role: 'courier', courierId: c.id })),
];
// [id, merchant, status, courier, customer, address, point, amount, notes]
const ORDERS = [
  ['ord-1001', 'm1', 'CREATED', null, 'سارة محمد', 'شارع 26 يوليو، الزمالك', at(30.0609, 31.2197), 185, ''],
  ['ord-1002', 'm2', 'CREATED', null, 'فهد ناصر', 'شارع الميرغني، مصر الجديدة', at(30.0911, 31.3225), 140, 'اتصل قبل ما توصل'],
  ['ord-1003', 'm2', 'DELIVERED', 'c3', 'منى عادل', 'شارع مكرم عبيد، مدينة نصر', at(30.066, 31.345), 320, ''],
  ['ord-1004', 'm1', 'CANCELLED', null, 'يوسف علي', 'شارع 9، المعادي', at(29.9602, 31.2569), 95, ''],
  ['ord-1005', 'm3', 'CREATED', null, 'هبة فؤاد', 'سموحة', at(31.2156, 29.9553), 260, ''],
  ['ord-1006', 'm3', 'IN_DELIVERY', 'c5', 'كريم سامي', 'سيدي جابر', at(31.219, 29.942), 410, 'الدور الرابع'],
  ['ord-1007', 'm3', 'DELIVERED', 'c4', 'نورهان أشرف', 'ميامي', at(31.269, 29.995), 350, ''],
  ['ord-1008', 'm4', 'CREATED', null, 'عمرو حسن', 'حي العرب', at(31.265, 32.295), 75, ''],
  ['ord-1009', 'm4', 'ASSIGNED', 'c7', 'دينا شريف', 'بورفؤاد', at(31.248, 32.319), 120, ''],
  ['ord-1010', 'm4', 'DELIVERED', 'c6', 'طارق لطفي', 'حي الزهور', at(31.256, 32.28), 90, ''],
  ['ord-1011', 'm5', 'CREATED', null, 'إيمان صبري', 'حي القومية، الزقازيق', at(30.596, 31.49), 210, ''],
  ['ord-1012', 'm5', 'DELAYED', 'c9', 'سامح عطية', 'بلبيس', at(30.42, 31.562), 165, ''],
  ['ord-1013', 'm5', 'RETURNED', 'c8', 'ليلى فتحي', 'منيا القمح', at(30.519, 31.346), 130, ''],
  ['ord-1014', 'm6', 'CREATED', null, 'مريم بطرس', 'الكرنك', at(25.718, 32.656), 275, ''],
  ['ord-1015', 'm6', 'IN_DELIVERY', 'c11', 'محمد القناوي', 'القرنة، البر الغربي', at(25.73, 32.61), 190, ''],
  ['ord-1016', 'm6', 'DELIVERED', 'c10', 'جورج حليم', 'كورنيش النيل', at(25.695, 32.637), 230, ''],
  ['ord-1017', 'm5', 'DELIVERED', 'c8', 'رضا الشافعي', 'حي الزهور، الزقازيق', at(30.578, 31.51), 240, ''],
];
const PATHS = {
  CREATED: ['CREATED'], CANCELLED: ['CREATED', 'CANCELLED'], ASSIGNED: ['CREATED', 'ASSIGNED'], IN_DELIVERY: ['CREATED', 'ASSIGNED', 'IN_DELIVERY'],
  DELAYED: ['CREATED', 'ASSIGNED', 'IN_DELIVERY', 'DELAYED'], DELIVERED: ['CREATED', 'ASSIGNED', 'IN_DELIVERY', 'DELIVERED'], RETURNED: ['CREATED', 'ASSIGNED', 'IN_DELIVERY', 'RETURNED'],
};
const NOTES = { CREATED: 'الطلب اتعمل', RETURNED: 'العميل مابيردش على الرقمين', CANCELLED: 'العميل غيّر رأيه', DELAYED: 'زحمة على الطريق' };

function buildOrder([id, merchantId, status, courierId, customerName, address, location, amount, notes], i) {
  const m = MERCHANTS.find((x) => x.id === merchantId);
  const n = String(i + 1).padStart(2, '0');
  const path = PATHS[status];
  const start = ['DELIVERED', 'RETURNED', 'CANCELLED'].includes(status) ? 180 + i * 20 : 15 * path.length;
  const history = path.map((s, k) => ({ status: s, at: minutesAgo(start - k * 12), by: 'seed', note: NOTES[s] || '' }));
  const { deliveryFee } = quoteDelivery(m, location);
  const pct = planById(m.plan).commissionPct;
  return {
    id, merchantId, governorate: m.governorate, customerName, customerPhone: `012000000${n}`, customerPhoneAlt: `015000000${n}`, address, location, amount, notes, deliveryFee,
    status, courierId, rated: false, returnReason: status === 'RETURNED' ? NOTES.RETURNED : null, version: 0, trackingToken: id,
    fees: status !== 'DELIVERED' ? null : {
      currency: config.currency, deliveryFee, merchantCommission: round2((amount * pct) / 100), commissionPct: pct, courierPlatformFee: config.platformFee, courierFeeWaived: false,
    },
    dispatch: { attempts: 0, rejectedBy: [], escalatedAt: null, respondBy: null },
    history, createdAt: history[0].at, updatedAt: history.at(-1).at,
  };
}

export async function seedDemo(store) {
  const t = now();
  for (const { plan, ...m } of MERCHANTS) {
    const trial = plan === 'STARTER';
    const subscription = { planId: plan, status: trial ? 'TRIAL' : 'ACTIVE', startedAt: t, renewsAt: addDays(trial ? config.trialDays : 30), dedicatedCouriers: 0 };
    const existing = await store.get('merchants', m.id);
    if (!existing) await store.insert('merchants', { ...m, subscription, createdAt: t, updatedAt: t });
    else if (!existing.governorate) await store.update('merchants', m.id, { ...m, subscription: existing.subscription || subscription, updatedAt: t });
  }
  for (const c of COURIERS) {
    const { status, ...profile } = c;
    const defaults = { feeCredits: c.id === 'c8' ? config.returnCompensationCredits : 0, ratingAvg: null, ratingCount: 0, earningsFeesPaid: 0 };
    const existing = await store.get('couriers', c.id);
    if (!existing) await store.insert('couriers', { ...c, ...defaults, createdAt: t, updatedAt: t });
    else if (!existing.governorate) await store.update('couriers', c.id, { ...(existing.feeCredits === undefined ? defaults : {}), ...profile, updatedAt: t });
  }
  for (const p of PRODUCTS) if (!(await store.get('products', p.id))) await store.insert('products', { ...p, createdAt: t, updatedAt: t });
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  for (const u of USERS) {
    const existing = await store.get('users', u.id);
    if (!existing) await store.insert('users', { ...u, passwordHash, createdAt: t });
    else if (existing.name !== u.name) await store.update('users', u.id, { name: u.name });
  }
  for (const o of ORDERS.map(buildOrder)) {
    const existing = await store.get('orders', o.id);
    if (!existing) {
      await store.insert('orders', o);
      await postOrder(store, o);
    } else if (!existing.governorate) {
      const { governorate, customerName, customerPhone, customerPhoneAlt, address, location, amount, notes, deliveryFee } = o;
      await store.update('orders', o.id, { governorate, customerName, customerPhone, customerPhoneAlt, address, location, amount, notes, deliveryFee });
    }
  }
  await seedQueues(store, passwordHash);
  await moveOldRecords(store);
}

// Something to decide on in every operations queue.
async function seedQueues(store, passwordHash) {
  const base = { createdAt: minutesAgo(300), updatedAt: minutesAgo(300) };
  const rows = {
    courier_applications: [
      { id: 'app-1', name: 'سيد عبد الحميد', email: 'apply1@demo.local', phone: '01100000091', governorate: 'SHARQIA', city: 'الزقازيق', vehicleType: 'motorcycle', experienceYears: 2 },
      { id: 'app-2', name: 'بيتر ناجي', email: 'apply2@demo.local', phone: '01100000092', governorate: 'LUXOR', city: 'الأقصر', vehicleType: 'car', experienceYears: 4 },
    ].map((a) => ({ ...a, passwordHash, status: 'PENDING', reviewNote: '' })),
    complaints: [
      { id: 'cmp-1', category: 'DELAY', message: 'الطلب متأخر عن ميعاده', orderId: 'ord-1012', againstRole: 'courier', contactName: 'سامح عطية', contactPhone: '01200000012', fromRole: 'customer' },
      { id: 'cmp-2', category: 'WRONG_ITEM', message: 'وصلني صنف غير اللي طلبته', orderId: 'ord-1007', againstRole: 'merchant', contactName: 'نورهان أشرف', contactPhone: '01200000007', fromRole: 'customer' },
    ].map((c) => ({ ...c, fromUserId: null, status: 'OPEN', resolution: '' })),
    vehicle_requests: [
      { id: 'veh-1', governorate: 'CAIRO', vehicleType: 'quarter_truck', pickupAddress: 'مدينة نصر، القاهرة', dropoffAddress: 'الزقازيق، الشرقية', distanceKm: 80, scheduledAt: addDays(2), cargoDescription: 'عفش شقة صغيرة', contactName: 'رامي عزت', contactPhone: '01200000093', merchantId: null, courierId: null, status: 'OPEN', currency: config.currency },
    ],
  };
  for (const [name, list] of Object.entries(rows)) for (const r of list) if (!(await store.get(name, r.id))) await store.insert(name, { ...r, ...base });
}

// Records created before the governorates (old Riyadh test data): Cairo, or the merchant's governorate.
async function moveOldRecords(store) {
  for (const name of ['merchants', 'couriers']) {
    for (const r of await store.list(name)) if (!r.governorate) await store.update(name, r.id, { governorate: 'CAIRO', location: null });
  }
  for (const o of await store.list('orders')) {
    if (o.governorate) continue;
    const governorate = (await store.get('merchants', o.merchantId))?.governorate || 'CAIRO';
    await store.update('orders', o.id, { governorate, address: governorateById(governorate).name, location: null });
  }
}
