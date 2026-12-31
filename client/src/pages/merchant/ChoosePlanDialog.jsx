// OWNER: Member 1 — Merchant. Confirm a plan change: current vs new, warnings for a downgrade,
// the cost estimate. «كمّل للدفع» goes to the checkout page (Checkout.jsx), which does the payment.
import { useNavigate } from 'react-router-dom';
import { formatMoney } from '../../shared/format.js';
import CostEstimate from './CostEstimate.jsx';
import Modal from './Modal.jsx';
import { copyFor } from './planCopy.js';

const limitText = (p) => (p.monthlyOrderLimit === null ? 'من غير حد' : `${p.monthlyOrderLimit.toLocaleString('en-US')} طلب`);
const priceOf = (p, couriers) => (p.id === 'FLEET' ? p.price * couriers : p.price);

function Row({ label, from, to }) {
  return (
    <tr className="border-t border-line">
      <th scope="row" className="py-2 text-start font-medium text-muted">{label}</th>
      <td className="py-2 text-center">{from}</td>
      <td className="py-2 text-center font-semibold">{to}</td>
    </tr>
  );
}

export default function ChoosePlanDialog({ plan, current, subscription, usage, couriers, volume, onClose }) {
  const navigate = useNavigate();
  const fleet = plan.id === 'FLEET';
  const newPrice = priceOf(plan, couriers);
  const oldPrice = subscription?.monthlyPrice ?? current?.price ?? 0;
  const sameFleet = current?.id === 'FLEET' && fleet;
  const smallerLimit = plan.monthlyOrderLimit !== null && (current?.monthlyOrderLimit === null || plan.monthlyOrderLimit < (current?.monthlyOrderLimit ?? 0));
  const downgrade = !sameFleet && current && (newPrice < oldPrice || smallerLimit);
  const used = usage?.ordersThisMonth ?? 0;
  const overLimit = plan.monthlyOrderLimit !== null && used >= plan.monthlyOrderLimit;
  const name = copyFor(plan).name;

  const toCheckout = () => { onClose(); navigate(`/merchant/checkout?plan=${plan.id}${fleet ? `&couriers=${couriers}` : ''}`); };

  return (
    <Modal title={sameFleet ? 'تحديث عدد المناديب' : `الاشتراك في باقة ${name}`} onClose={onClose}>
      <div className="grid gap-4">
        {current && (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-muted">
                <th scope="col" className="w-1/3" />
                <th scope="col" className="pb-1 font-medium">دلوقتي: {copyFor(current).name}</th>
                <th scope="col" className="pb-1 font-medium text-primary">الجديدة: {name}</th>
              </tr>
            </thead>
            <tbody>
              <Row label="في الشهر" from={<span dir="ltr">{formatMoney(oldPrice)}</span>} to={<span dir="ltr">{formatMoney(newPrice)}</span>} />
              <Row label="الطلبات" from={limitText(current)} to={limitText(plan)} />
              <Row label="العمولة" from={`${current.commissionPct}%`} to={`${plan.commissionPct}%`} />
              {fleet && <Row label="المناديب" from={subscription?.dedicatedCouriers || '—'} to={couriers} />}
            </tbody>
          </table>
        )}

        {downgrade && (
          <div className="grid gap-1 rounded-btn bg-warning-soft p-3 text-sm" role="note">
            <p className="font-semibold"><i className="bi bi-exclamation-triangle me-1 text-warning" aria-hidden="true" />دي باقة أقل من باقتك.</p>
            <p>باقتك الحالية ({copyFor(current).name}) هتتلغي، وهتدفع رسوم الباقة الجديدة.</p>
            {overLimit && <p className="text-danger">عملت {used} طلب الشهر ده، وحد الباقة الجديدة {plan.monthlyOrderLimit}، فمش هتقدر تعمل طلبات جديدة لحد أول الشهر الجاي.</p>}
          </div>
        )}

        <CostEstimate plan={plan} current={current} volume={volume} couriers={couriers} currentCouriers={subscription?.dedicatedCouriers} />

        <div className="rounded-btn border border-dashed border-line p-3">
          <p className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-semibold">الإجمالي</span>
            <span className="text-xl font-extrabold" dir="ltr">{formatMoney(newPrice)}</span>
          </p>
          <p className="masar-meta mt-1"><i className="bi bi-info-circle me-1" aria-hidden="true" />في الصفحة الجاية هتأكد بياناتك وتختار طريقة الدفع. الباقة بتتفعّل لمدة 30 يوم.</p>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn btn-masar-outline" onClick={onClose}>رجوع</button>
          <button type="button" className="btn btn-masar-primary" onClick={toCheckout}>
            كمّل للدفع<i className="bi bi-arrow-left" aria-hidden="true" />
          </button>
        </div>
      </div>
    </Modal>
  );
}
