// OWNER: Member 1 — Merchant. Number cards at the top of the dashboard:
// three order counts, then the money: what the platform holds before its cut, and the net after it.
// Cash and card both reach the platform (cash through the courier), and the merchant is paid by the platform.
import { formatMoney } from '../../shared/format.js';

function Kpi({ label, value, icon, tone, hint, className = '' }) {
  return (
    <div className={`card flex items-start justify-between gap-3 p-4 ${className}`}>
      <div className="min-w-0">
        <p className="text-muted">{label}</p>
        <p className="masar-kpi mt-1 truncate">{value}</p>
        {hint && <p className="masar-meta mt-0.5">{hint}</p>}
      </div>
      <i className={`bi ${icon} text-2xl ${tone}`} aria-hidden="true" />
    </div>
  );
}

// balance.due is already net: the server's ledger takes the commission and return fees out.
// The amount before the cut is rebuilt from the orders' own fees, so both cards add up.
export default function KpiCards({ numbers, balance, cut, split, commissionPct, loading, failed }) {
  const show = (n) => (loading ? '…' : failed ? '—' : n); // '—' not 0 when the orders didn't load
  const money = balance && !failed;
  const taken = cut.commission + cut.returnFees;

  let netHint = 'بعد عمولة المنصة';
  if (money) {
    netHint = `بعد عمولة المنصة${commissionPct != null ? ` ${commissionPct}%` : ''} (${formatMoney(cut.commission)})`;
    if (cut.returnFees > 0) netHint += ` ومصاريف المرتجع (${formatMoney(cut.returnFees)})`;
  }

  return (
    <div className="grid grid-cols-6 gap-3">
      <Kpi className="col-span-2" label="طلبات النهارده" value={show(numbers.today)} icon="bi-box-seam" tone="text-primary" />
      <Kpi className="col-span-2" label="في الطريق" value={show(numbers.onTheWay)} icon="bi-truck" tone="text-info" hint="دلوقتي" />
      <Kpi className="col-span-2" label="اتسلّمت" value={show(numbers.deliveredToday)} icon="bi-check2-circle" tone="text-success" hint="النهارده" />
      <Kpi
        className="col-span-6 sm:col-span-3"
        label="مستحقاتك عند المنصة"
        value={money ? formatMoney(balance.due + taken) : show('—')}
        icon="bi-wallet2"
        tone="text-purple"
        hint={money && split && (split.cash || split.card)
          ? `قبل عمولة المنصة · كاش ${formatMoney(split.cash)} · فيزا ${formatMoney(split.card)}`
          : 'قبل عمولة المنصة'}
      />
      <Kpi
        className="col-span-6 sm:col-span-3"
        label="الصافي ليك"
        value={money ? formatMoney(balance.due) : show('—')}
        icon="bi-cash-coin"
        tone="text-success"
        hint={netHint}
      />
    </div>
  );
}
