// OWNER: Member 1 — Merchant Dashboard (branch: feature/merchant-dashboard)
// Layout from docs/design/merchant.png: cards + plan usage + orders on the right, new-order form on the left.
// Views: الطلبات (default), الشكاوى (?view=complaints) and تقييمي (?view=rating), plus "راسل العمليات"
// from any view. ?order=<id> shows one order (or «الطلب مش موجود»).
import { useCallback, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { formatDate, formatMoney } from '../../shared/format.js';
import { useOrders } from '../../shared/useOrders.js';
import KpiCards from './KpiCards.jsx';
import OrdersTable from './OrdersTable.jsx';
import PlanUsage from './PlanUsage.jsx';
import PlanReport from './PlanReport.jsx';
import StatusChart from './StatusChart.jsx';
import NewOrderForm from './NewOrderForm.jsx';
import { dashboardNumbers, paymentSplit, platformCut } from './orderStats.js';
import { useMerchantAccount } from './useMerchantAccount.js';
import { friendlyError } from './friendlyError.js';
import ComplaintsPanel from './ComplaintsPanel.jsx';
import { useSupport } from '../../shared/support.jsx';
import OpsChat from './OpsChat.jsx';
import OrderDetails from './OrderDetails.jsx';
import RatingPage from './RatingPage.jsx';
import SuccessAlert from './SuccessAlert.jsx';
import MerchantShell, { ThemeToggle } from './MerchantShell.jsx';
import PointsCard from './PointsCard.jsx';

const VIEWS = [
  { id: 'orders', label: 'الطلبات', icon: 'bi-box-seam' },
  { id: 'complaints', label: 'الشكاوى', icon: 'bi-chat-left-text' },
  { id: 'rating', label: 'تقييمي', icon: 'bi-star' },
  { id: 'report', label: 'تقرير الباقة', icon: 'bi-bar-chart-line' },
];
const VIEW_IDS = new Set(VIEWS.map((v) => v.id));

const POLL_MS = 15000; // new orders and status changes show up without a reload

export default function MerchantDashboard() {
  // The API scopes orders to the signed-in merchant, so no merchantId is needed.
  const { orders, loading, error, refresh } = useOrders({}, POLL_MS);
  const account = useMerchantAccount();
  const numbers = dashboardNumbers(orders);
  const problem = error || account.error; // shown once at the top, in Arabic
  const noOrders = !!error && orders.length === 0; // a failed poll keeps the last orders on screen
  const retry = () => { refresh(); account.refresh(); };
  const [params, setParams] = useSearchParams();
  const view = VIEW_IDS.has(params.get('view')) ? params.get('view') : 'orders';
  const orderId = params.get('order');
  const support = useSupport(20000);
  const [chatOpen, setChatOpen] = useState(false);
  const closeChat = useCallback(() => setChatOpen(false), []); // stable, so the chat's Escape listener isn't re-added each render
  // Checkout (Checkout.jsx) comes back here with { paid } in the router state: show it once, then clear it
  // so a reload or Back doesn't show it again.
  const location = useLocation();
  const navigate = useNavigate();
  const paid = location.state?.paid;
  const closePaid = useCallback(() => navigate(`${location.pathname}${location.search}`, { replace: true, state: null }), [navigate, location.pathname, location.search]);

  return (
    <MerchantShell>
    {/* minmax(0,1fr) everywhere: a wide table scrolls inside its card instead of widening the page on phones */}
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      {paid && (
        <SuccessAlert title={`باقة ${paid.plan} اتفعّلت`} onClose={closePaid}>
          {paid.amount > 0 && <p>دفعت <b className="text-ink" dir="ltr">{formatMoney(paid.amount)}</b>{paid.method ? ` بـ ${paid.method}` : ''}.</p>}
          <p>بتتجدد يوم <span dir="ltr">{formatDate(paid.renewsAt).split(',')[0]}</span>.</p>
        </SuccessAlert>
      )}

      {orderId ? (
        <OrderDetails key={orderId} orderId={orderId} merchantName={account.merchant?.name} sla={account.sla} onChat={() => setChatOpen(true)} />
      ) : (
        <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1>أهلاً{account.merchant ? `، ${account.merchant.name}` : ''}</h1>
        <div className="flex flex-wrap gap-2">
          <ThemeToggle />
          <button type="button" className="btn btn-masar-outline" onClick={() => setChatOpen(true)} aria-haspopup="dialog">
            <i className="bi bi-chat-dots" aria-hidden="true" />راسل العمليات
            {support.unread > 0 && <span className="rounded-full bg-danger px-1.5 text-xs text-white">{support.unread}</span>}
          </button>
          {/* Below xl the form sits under the orders: jump straight to it */}
          <a href="#new-order" className={`btn btn-masar-primary xl:hidden ${view === 'orders' ? '' : 'hidden'}`}>
            <i className="bi bi-plus-lg" aria-hidden="true" />طلب جديد
          </a>
          <button type="button" className="btn btn-masar-outline" onClick={() => { refresh(); account.refresh(); }}>
            <i className="bi bi-arrow-clockwise" aria-hidden="true" />تحديث
          </button>
        </div>
      </header>

      {problem && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-danger bg-danger-soft p-3 text-danger" role="alert">
          <span>{friendlyError(problem)}</span>
          <button type="button" className="btn btn-masar-outline min-h-9 bg-card" onClick={retry}>جرّب تاني</button>
        </div>
      )}

      {view !== 'rating' && <PointsCard standing={account.merchant?.standing} />}

      <nav className="grid grid-cols-2 gap-1 rounded-btn bg-card p-1 shadow-sm sm:flex sm:justify-self-start" aria-label="أقسام لوحة التاجر">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            aria-current={view === v.id ? 'page' : undefined}
            className={`btn min-h-9 ${view === v.id ? 'btn-masar-primary' : 'text-muted hover:text-ink'}`}
            onClick={() => setParams(v.id === 'orders' ? {} : { view: v.id })}
          >
            <i className={`bi ${v.icon}`} aria-hidden="true" />{v.label}
          </button>
        ))}
      </nav>

      {view === 'complaints' && <ComplaintsPanel orders={orders} />}
      {view === 'rating' && <RatingPage />}
      {view === 'report' && <PlanReport orders={orders} merchant={account.merchant} loading={loading || account.loading} />}

      <div className={`grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px] ${view === 'orders' ? '' : 'hidden'}`}>
        {/* Right column (RTL): numbers and orders */}
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
          <KpiCards
            numbers={numbers}
            balance={account.balance}
            cut={platformCut(orders)}
            split={paymentSplit(orders)}
            commissionPct={account.commissionPct}
            loading={loading || account.loading}
            failed={noOrders}
          />
          <PlanUsage usage={account.merchant?.usage} />
          <StatusChart orders={orders} loading={loading} failed={noOrders} />

          <OrdersTable
            orders={orders}
            loading={loading}
            error={error}
            onChange={refresh}
            merchantName={account.merchant?.name}
            sla={account.sla}
          />
        </div>

        {/* Left column (RTL): new order form */}
        <aside id="new-order" className="card scroll-mt-4 p-4 xl:sticky xl:top-6">
          <NewOrderForm merchant={account.merchant} onCreated={() => { refresh(); account.refresh(); }} />
        </aside>
      </div>
        </>
      )}

      <OpsChat open={chatOpen} onClose={closeChat} orders={orders} support={support} />
    </div>
    </MerchantShell>
  );
}
