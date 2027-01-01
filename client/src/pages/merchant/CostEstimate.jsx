// OWNER: Member 1 — Merchant. Cost estimate (still under review — self-contained, so it can be dropped
// by removing one line in ChoosePlanDialog): what the current and the new plan would cost a month at
// the merchant's own volume, subscription + commission.
import { formatMoney } from '../../shared/format.js';
import { monthlyCost } from './planMath.js';

export default function CostEstimate({ plan, current, volume, couriers, currentCouriers }) {
  if (!volume?.count) return null;
  const next = monthlyCost(plan, volume, couriers);
  const now = current && current.id !== plan.id ? monthlyCost(current, volume, currentCouriers || 1) : null;
  const diff = now ? now.total - next.total : 0;

  return (
    <div className="grid gap-1.5 rounded-btn bg-info-soft p-3 text-sm">
      <p className="font-semibold"><i className="bi bi-calculator me-1 text-primary" aria-hidden="true" />تكلفتك المتوقعة في الشهر</p>
      <p className="masar-meta">على حجم شغلك آخر 30 يوم: {volume.count} طلب، متوسط الطلب <span dir="ltr">{formatMoney(Math.round(volume.avg))}</span></p>
      <p className="flex flex-wrap justify-between gap-2">
        <span>على الباقة الجديدة (اشتراك + عمولة)</span>
        <span className="font-bold" dir="ltr">{formatMoney(Math.round(next.total))}</span>
      </p>
      {now && (
        <p className="flex flex-wrap justify-between gap-2 text-muted">
          <span>على باقتك دلوقتي</span>
          <span dir="ltr">{formatMoney(Math.round(now.total))}</span>
        </p>
      )}
      {now && Math.round(diff) !== 0 && (
        <p className={`font-semibold ${diff > 0 ? 'text-success' : 'text-ink'}`}>
          {diff > 0 ? 'هتوفّر' : 'هتدفع زيادة'} حوالي <span dir="ltr">{formatMoney(Math.abs(Math.round(diff)))}</span> في الشهر.
        </p>
      )}
      {!next.fits && <p className="text-danger">حجم شغلك أكبر من حد الباقة دي.</p>}
    </div>
  );
}
