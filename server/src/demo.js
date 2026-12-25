// Demo data for local dev, tests and the shared Atlas cluster.
// Non-destructive: inserts what is missing and back-fills new fields on old records.
import { hashPassword } from './auth.js';
import { config } from './config.js';

export const DEMO_PASSWORD = 'Demo@1234';

const now = () => new Date().toISOString();
const addDays = (d) => new Date(Date.now() + d * 86400000).toISOString();

const MERCHANTS = [
  { id: 'm1', name: 'Al Noor Restaurant', phone: '0500000001', address: 'Olaya St', location: { lat: 24.6911, lng: 46.6853 }, returnPolicyAccepted: true,
    subscription: { planId: 'GROWTH', status: 'ACTIVE' } },
  { id: 'm2', name: 'Green Market', phone: '0500000002', address: 'King Fahd Rd', location: { lat: 24.7136, lng: 46.6753 }, returnPolicyAccepted: false,
    subscription: { planId: 'STARTER', status: 'TRIAL' } },
];
const COURIERS = [
  { id: 'c1', name: 'Ahmed Ali', phone: '0550000001', status: 'AVAILABLE', vehicleType: 'motorcycle', location: { lat: 24.7001, lng: 46.6801 } },
  { id: 'c2', name: 'Omar Saleh', phone: '0550000002', status: 'AVAILABLE', vehicleType: 'car', location: { lat: 24.72, lng: 46.66 } },
  { id: 'c3', name: 'Khaled Hassan', phone: '0550000003', status: 'OFFLINE', vehicleType: 'quarter_truck', location: { lat: 24.68, lng: 46.7 } },
];
const USERS = [
  { id: 'u-admin', email: 'admin@demo.local', name: 'Ops Admin', role: 'admin' },
  { id: 'u-m1', email: 'merchant1@demo.local', name: 'Al Noor owner', role: 'merchant', merchantId: 'm1' },
  { id: 'u-m2', email: 'merchant2@demo.local', name: 'Green Market owner', role: 'merchant', merchantId: 'm2' },
  { id: 'u-c1', email: 'courier1@demo.local', name: 'Ahmed Ali', role: 'courier', courierId: 'c1' },
  { id: 'u-c2', email: 'courier2@demo.local', name: 'Omar Saleh', role: 'courier', courierId: 'c2' },
  { id: 'u-c3', email: 'courier3@demo.local', name: 'Khaled Hassan', role: 'courier', courierId: 'c3' },
];
const ORDERS = [
  { id: 'ord-1001', merchantId: 'm1', customerName: 'Sara Mohammed', customerPhone: '0540000001', customerPhoneAlt: '0540000011', address: 'Al Malqa', location: { lat: 24.8012, lng: 46.6201 }, amount: 85, notes: '' },
  { id: 'ord-1002', merchantId: 'm2', customerName: 'Fahad Nasser', customerPhone: '0540000002', customerPhoneAlt: '0540000022', address: 'Al Yasmin', location: { lat: 24.825, lng: 46.64 }, amount: 140, notes: 'Call on arrival' },
];

export async function seedDemo(store) {
  const t = now();
  for (const m of MERCHANTS) {
    const sub = { ...m.subscription, startedAt: t, renewsAt: addDays(m.subscription.status === 'TRIAL' ? config.trialDays : 30), dedicatedCouriers: 0 };
    const existing = await store.get('merchants', m.id);
    if (!existing) await store.insert('merchants', { ...m, subscription: sub, createdAt: t, updatedAt: t });
    else if (!existing.subscription) await store.update('merchants', m.id, { subscription: sub, returnPolicyAccepted: m.returnPolicyAccepted, updatedAt: t });
  }
  for (const c of COURIERS) {
    const defaults = { feeCredits: 0, ratingAvg: null, ratingCount: 0, earningsFeesPaid: 0, vehicleType: c.vehicleType };
    const existing = await store.get('couriers', c.id);
    if (!existing) await store.insert('couriers', { ...c, ...defaults, createdAt: t, updatedAt: t });
    else if (existing.feeCredits === undefined) await store.update('couriers', c.id, { ...defaults, updatedAt: t });
  }
  const hash = await hashPassword(DEMO_PASSWORD);
  for (const u of USERS) {
    if (!(await store.get('users', u.id))) await store.insert('users', { ...u, passwordHash: hash, createdAt: t });
  }
  for (const o of ORDERS) {
    const existing = await store.get('orders', o.id);
    const base = { status: 'CREATED', courierId: null, deliveryFee: config.defaultDeliveryFee, fees: null, rated: false, returnReason: null, version: 0, trackingToken: o.id, dispatch: { attempts: 0, rejectedBy: [], escalatedAt: null } };
    if (!existing) {
      await store.insert('orders', { ...o, ...base, history: [{ status: 'CREATED', at: t, by: 'seed', note: 'Seeded' }], createdAt: t, updatedAt: t });
    } else if (existing.customerPhoneAlt === undefined) {
      await store.update('orders', o.id, { customerPhoneAlt: o.customerPhoneAlt, deliveryFee: config.defaultDeliveryFee, rated: false });
    }
  }
}
