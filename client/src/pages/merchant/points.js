// OWNER: Member 1 — Merchant. Arabic text for the merchant's points (server/src/standing.js):
// start at 100 (the most), complaints that were the merchant's fault take points, 4–5 star ratings give some back.
// 60 or less = warning, 50 or less = suspended 3 days, then probation until back above 60.
import { formatDate } from '../../shared/format.js';

export const LEVEL = {
  GOOD: { label: 'كويس', icon: 'bi-patch-check-fill', chip: 'bg-success-soft text-success', bar: 'bg-success' },
  WARNING: { label: 'تحذير', icon: 'bi-exclamation-triangle-fill', chip: 'bg-warning-soft text-ink', bar: 'bg-warning' },
  PROBATION: { label: 'تحت الملاحظة', icon: 'bi-eye-fill', chip: 'bg-warning-soft text-ink', bar: 'bg-warning' },
  SUSPENDED: { label: 'موقوف مؤقتًا', icon: 'bi-pause-circle-fill', chip: 'bg-danger-soft text-danger', bar: 'bg-danger' },
  BANNED: { label: 'الحساب مقفول', icon: 'bi-x-octagon-fill', chip: 'bg-danger-soft text-danger', bar: 'bg-danger' },
};

const day = (iso) => formatDate(iso).split(',')[0];

// One sentence under the points: what this number means for the merchant right now.
export function standingMessage(s) {
  const toSuspend = s.points - s.suspendAt;
  switch (s.level) {
    case 'GOOD': return s.points === s.max
      ? 'نقاطك كاملة. حافظ عليها.'
      : `كل تقييم 5 نجوم بيرجّعلك نقطتين لحد ما توصل ${s.max}.`;
    case 'WARNING': return `تحذير: فاضلك ${toSuspend} ${toSuspend === 1 ? 'نقطة' : 'نقاط'} وحسابك يتوقف ${s.suspendDays} أيام لو وصلت ${s.suspendAt}.`;
    case 'SUSPENDED': return `حسابك موقوف لحد ${day(s.suspendedUntil)}. مش هتقدر تعمل طلبات جديدة لحد ما الإيقاف يخلص.`;
    case 'PROBATION': return `رجعت من الإيقاف. أي شكوى جديدة من غلطك قبل ما توصل فوق ${s.warnAt} هتقفل حسابك نهائي.`;
    case 'BANNED': return 'حسابك اتقفل نهائي بسبب تكرار الشكاوى. كلّم العمليات لو عندك اعتراض.';
    default: return '';
  }
}

// Shown instead of the new order form while the merchant can't create orders.
export function blockedText(s) {
  if (s?.level === 'SUSPENDED') return `حسابك موقوف لحد ${day(s.suspendedUntil)} لأن نقاطك وصلت ${s.points}. الطلبات الجديدة هترجع بعد الإيقاف.`;
  if (s?.level === 'BANNED') return 'حسابك اتقفل نهائي بسبب تكرار الشكاوى، ومش هتقدر تعمل طلبات جديدة.';
  return null;
}

// The server's answer to POST /orders while suspended or closed
export function blockedByError(err) {
  if (err?.code === 'ACCOUNT_SUSPENDED') return blockedText({ level: 'SUSPENDED', ...err.details });
  if (err?.code === 'ACCOUNT_BANNED') return blockedText({ level: 'BANNED' });
  return null;
}
