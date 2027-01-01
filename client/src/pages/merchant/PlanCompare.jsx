// OWNER: Member 1 — Merchant. Detailed comparison under the plan cards: one column per plan.
// Price, orders and commission come from GET /plans; the feature rows are the same extras as the cards
// (planCopy.js) laid out side by side. On phones the table scrolls sideways with the row names pinned.
import { formatMoney } from '../../shared/format.js';
import { copyFor } from './planCopy.js';

const YES = <><i className="bi bi-check-lg text-lg text-success" aria-hidden="true" /><span className="sr-only">موجودة</span></>;
const NO = <><i className="bi bi-dash text-lg text-muted" aria-hidden="true" /><span className="sr-only">مش موجودة</span></>;

// Feature rows: what each plan gets. Text where it's more than yes/no.
const ROWS = [
  { label: 'تجربة مجانية', STARTER: '14 يوم', GROWTH: NO, BUSINESS: NO, FLEET: NO },
  { label: 'لينك تتبع مباشر لعميلك', STARTER: YES, GROWTH: YES, BUSINESS: YES, FLEET: YES },
  // No «priority couriers» row: the server puts orders first only for merchants who accept returns
  // (the return-policy switch), whatever their plan.
  { label: 'مناديب مخصصين لشركتك', STARTER: NO, GROWTH: NO, BUSINESS: NO, FLEET: YES },
  { label: 'تقارير', STARTER: NO, GROWTH: 'عن طلباتك', BUSINESS: 'فورية: الطلبات وآراء العملاء', FLEET: 'من لوحة العمليات' },
  { label: 'الدعم', STARTER: 'بالإيميل', GROWTH: 'بالإيميل', BUSINESS: 'دعم مخصص ليك', FLEET: 'متابعة من العمليات' },
  { label: 'التعاقد', STARTER: 'اشتراك شهري', GROWTH: 'اشتراك شهري', BUSINESS: 'اشتراك شهري', FLEET: 'عقد شهري' },
];

const price = (p) => (p.price === 0 ? 'مجانًا' : <><span dir="ltr">{formatMoney(p.price)}</span>{p.id === 'FLEET' && <span className="masar-meta block">لكل مندوب</span>}</>);
const orders = (p) => (p.monthlyOrderLimit === null ? 'من غير حد' : p.monthlyOrderLimit.toLocaleString('en-US'));
const commission = (p) => (p.commissionPct ? `${p.commissionPct}%` : 'من غير عمولة');

export default function PlanCompare({ plans, currentPlanId }) {
  if (!plans.length) return null;
  const rows = [
    { label: 'السعر في الشهر', cell: price, strong: true },
    { label: 'طلبات في الشهر', cell: orders },
    { label: 'العمولة على الطلب اللي يتسلّم', cell: commission },
    ...ROWS.map((r) => ({ label: r.label, cell: (p) => r[p.id] ?? NO })),
  ];
  const col = (p) => (p.id === currentPlanId ? 'bg-primary/5' : '');

  return (
    <section className="card grid grid-cols-[minmax(0,1fr)] gap-3 p-5" aria-labelledby="compare-title">
      <h2 id="compare-title" className="text-lg">قارن بين الباقات</h2>
      <div className="relative -mx-5 overflow-x-auto px-5">
        <table className="w-full min-w-[600px] border-separate border-spacing-0 text-sm">
          <caption className="sr-only">مقارنة تفصيلية بين الباقات الأربعة</caption>
          <thead>
            <tr>
              <th scope="col" className="sticky start-0 z-10 w-32 bg-card sm:w-44 pb-3 text-start font-medium text-muted">الميزة</th>
              {plans.map((p) => (
                <th key={p.id} scope="col" className={`rounded-t-btn px-2 pb-3 pt-2 text-center ${col(p)}`}>
                  <span className="block text-base font-bold text-ink">{copyFor(p).name}</span>
                  {p.id === currentPlanId
                    ? <span className="text-xs font-semibold text-primary">باقتك الحالية</span>
                    : <span className="masar-meta" dir="ltr">{p.name.split(' (')[0]}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <th scope="row" className="sticky start-0 z-10 border-t border-line bg-card py-3 pe-3 text-start font-medium">{r.label}</th>
                {plans.map((p) => (
                  <td key={p.id} className={`border-t border-line px-2 py-3 text-center ${r.strong ? 'font-bold' : ''} ${col(p)}`}>{r.cell(p)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
