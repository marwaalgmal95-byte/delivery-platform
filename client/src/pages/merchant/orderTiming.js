// OWNER: Member 1 — Merchant. How long each order has been in its stage, and the times we promise the customer.
// All times come from order.history (UTC). The only target the API gives is meta.slaMinutes
// (created → delivered, 35 by default). PICKUP_TARGET_MIN is our own guess for "a courier has it":
// change it here if the team agrees on another number.
import { formatDate } from '../../shared/format.js';
import { enteredAt } from './orderStats.js';

export const DEFAULT_SLA_MIN = 35;
export const PICKUP_TARGET_MIN = 10;

const MIN = 60000;
const minutesBetween = (from, to) => Math.max(0, Math.floor((new Date(to) - new Date(from)) / MIN));
const addMin = (iso, m) => new Date(new Date(iso).getTime() + m * MIN).toISOString();

// Automatic dispatch only offers the order: the courier has until dispatch.respondBy (60 s) to accept,
// or it goes back to CREATED. Orders taken by hand have no respondBy.
export const awaitingCourier = (order) => order.status === 'ASSIGNED' && !!order.dispatch?.respondBy;

// "4 د" · "1 س 20 د"
export function duration(min) {
  if (min < 1) return 'أقل من دقيقة';
  if (min < 60) return `${min} د`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} س ${m} د` : `${h} س`;
}

// One line under the status badge: what is happening and since when. tone: muted | warning | danger | success
export function stageTiming(order, now, sla = DEFAULT_SLA_MIN) {
  const since = (status) => minutesBetween(enteredAt(order, status) || order.updatedAt, now);
  const total = minutesBetween(order.createdAt, now);
  const late = total > sla;

  switch (order.status) {
    case 'CREATED': {
      const m = since('CREATED');
      return { text: `مستني مندوب من ${duration(m)}`, tone: late ? 'danger' : m >= PICKUP_TARGET_MIN ? 'warning' : 'muted' };
    }
    case 'ASSIGNED': {
      if (awaitingCourier(order)) return { text: 'مستني موافقة المندوب', tone: 'muted' };
      const m = since('ASSIGNED');
      return { text: `المندوب استلمه من ${duration(m)}`, tone: late ? 'danger' : m >= PICKUP_TARGET_MIN ? 'warning' : 'muted' };
    }
    case 'IN_DELIVERY':
      return { text: `اتحرك من ${duration(since('IN_DELIVERY'))}`, tone: late ? 'danger' : 'muted' };
    case 'DELAYED':
      return { text: `متأخر من ${duration(since('DELAYED'))}`, tone: 'danger' };
    case 'DELIVERED': {
      const took = minutesBetween(order.createdAt, enteredAt(order, 'DELIVERED') || order.updatedAt);
      return { text: `اتسلّم في ${duration(took)}`, tone: took > sla ? 'warning' : 'success' };
    }
    default:
      return null; // CANCELLED / RETURNED: the reason matters more than the time
  }
}

// The stages the customer sees in the WhatsApp message: a real time once reached, an estimate before.
export function customerStages(order, sla = DEFAULT_SLA_MIN) {
  const assigned = awaitingCourier(order) ? null : enteredAt(order, 'ASSIGNED');
  const moving = enteredAt(order, 'IN_DELIVERY');
  const delivered = enteredAt(order, 'DELIVERED');
  return [
    { label: 'الطلب اتسجّل', at: order.createdAt, done: true },
    { label: 'المندوب يستلم الطلب', at: assigned || addMin(order.createdAt, PICKUP_TARGET_MIN), done: !!assigned },
    { label: 'المندوب يتحرك ليك', at: moving || addMin(assigned || order.createdAt, assigned ? PICKUP_TARGET_MIN : PICKUP_TARGET_MIN * 2), done: !!moving },
    { label: 'التسليم', at: delivered || addMin(order.createdAt, sla), done: !!delivered },
  ];
}

// Why a cancelled / returned / late order ended up there, from its history.
export function problemReason(order) {
  const h = [...(order.history || [])].reverse().find((x) => x.status === order.status);
  const note = order.status === 'RETURNED' ? order.returnReason || h?.note : h?.note;
  return { note: note?.trim() || null, at: h?.at || order.updatedAt, by: h?.by || null };
}

// The WhatsApp text: each stage with ✅ and its real time once reached, ⏳ and an estimate before.
export function whatsappMessage(order, merchantName, url, sla) {
  const lines = customerStages(order, sla).map((s) => `${s.done ? '✅' : '⏳'} ${s.label}: ${s.done ? '' : 'حوالي '}${formatDate(s.at)}`);
  return [
    `أهلاً ${order.customerName}،`,
    `طلبك من ${merchantName || 'المحل'} بيتوصّل مع «مسار». دي مواعيد كل مرحلة:`,
    '',
    ...lines,
    '',
    `تابع طلبك لحظة بلحظة: ${url}`,
  ].join('\n');
}
