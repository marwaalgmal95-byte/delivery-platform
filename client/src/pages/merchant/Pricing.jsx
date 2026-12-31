// OWNER: Member 1 — Merchant (branch: feature/merchant-pricing)
// /pricing: the merchant's subscription, usage and return policy on top, then the four plans as cards.
// Open to visitors too (only the cards, which send them to sign up).
// Choosing a plan opens a confirm dialog, then the checkout page (?checkout=<planId>&couriers=N) with a
// simulated payment, which ends on the merchant dashboard. Cancelling has its own dialog.
// Under the cards: a detailed comparison table and a short FAQ.
import { useCallback, useMemo, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import CancelPlanDialog from './CancelPlanDialog.jsx';
import Checkout from './Checkout.jsx';
import ChoosePlanDialog from './ChoosePlanDialog.jsx';
import { friendlyError } from './friendlyError.js';
import { orderVolume, returnsSplit } from './planMath.js';
import PlanCard from './PlanCard.jsx';
import PlanCompare from './PlanCompare.jsx';
import PlanFaq from './PlanFaq.jsx';
import { FLEET_MAX, FLEET_MIN } from './planCopy.js';
import ReturnPolicy from './ReturnPolicy.jsx';
import SubscriptionCard from './SubscriptionCard.jsx';
import SuccessAlert from './SuccessAlert.jsx';
import { useClock } from './useClock.js';
import { usePlans } from './usePlans.js';
import MerchantShell, { ThemeToggle } from './MerchantShell.jsx';
import { useSignedInRole } from './merchantSession.js';

function Skeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => <div key={i} className="card h-96 animate-pulse bg-line/40" />)}
    </div>
  );
}

// Public for visitors (no side menu, no theme). A signed-in merchant gets the merchant shell:
// light/dark, and a jump to /login if the session ends. Checkout is for merchants only.
export default function Pricing() {
  const role = useSignedInRole();
  const [params] = useSearchParams();
  if (role === 'merchant') return <MerchantShell><PricingContent /></MerchantShell>;
  if (params.get('checkout')) return <Navigate to="/signup" replace />;
  return <PricingContent />;
}

function PricingContent() {
  const { plans, merchant, orders, isMerchant, currentPlanId, loading, error, refresh } = usePlans();
  const [couriers, setCouriers] = useState(null); // Fleet counter; starts at the merchant's own count
  const [choosing, setChoosing] = useState(null); // plan in the confirm dialog
  const [cancelling, setCancelling] = useState(false);
  const sub = merchant?.subscription;
  const myCouriers = sub?.dedicatedCouriers || 0;
  const fleetCount = couriers ?? (myCouriers || 1);
  const status = sub?.status;
  const now = useClock(60000);
  const blocked = status === 'CANCELLED' || (status === 'TRIAL' && sub?.renewsAt < now);
  const volume = useMemo(() => orderVolume(orders, now), [orders, now]);
  const returns = useMemo(() => returnsSplit(orders, now), [orders, now]);
  const close = useCallback(() => setChoosing(null), []);
  const closeCancel = useCallback(() => setCancelling(false), []);
  const [cancelled, setCancelled] = useState(false); // shows the alert after cancelling
  const closeAlert = useCallback(() => setCancelled(false), []);
  const afterCancel = useCallback(() => { setCancelling(false); setCancelled(true); refresh(); }, [refresh]);
  const [params] = useSearchParams();
  const checkoutId = params.get('checkout');

  // What the button on each card does for a signed-in merchant.
  function choice(plan) {
    if (plan.id !== currentPlanId) return { onChoose: () => setChoosing(plan) };
    if (blocked) return { onChoose: () => setChoosing(plan), chooseLabel: 'فعّل الباقة تاني' };
    if (plan.id === 'FLEET' && fleetCount !== myCouriers) return { onChoose: () => setChoosing(plan), chooseLabel: 'حدّث عدد المناديب' };
    return {};
  }

  if (checkoutId) {
    if (!isMerchant) return <Navigate to="/signup" replace />;
    if (loading && !merchant) return <div className="card h-96 animate-pulse bg-line/40" aria-busy="true" />;
    const plan = plans.find((p) => p.id === checkoutId);
    if (!plan || !merchant) return <Navigate to="/pricing" replace />;
    const n = Math.min(FLEET_MAX, Math.max(FLEET_MIN, parseInt(params.get('couriers'), 10) || myCouriers || 1));
    return <Checkout key={plan.id} plan={plan} merchant={merchant} couriers={n} />;
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1>الباقات</h1>
          <p className="text-muted">اشتراك شهري، تقدر تغيّره في أي وقت. الأسعار بالجنيه المصري.</p>
        </div>
        {isMerchant && <ThemeToggle />}
      </header>

      {error && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-danger bg-danger-soft p-3 text-danger" role="alert">
          <span>{friendlyError(error)}</span>
          <button type="button" className="btn btn-masar-outline min-h-9 bg-card" onClick={refresh}>جرّب تاني</button>
        </div>
      )}

      {merchant && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <SubscriptionCard merchant={merchant} now={now} returns={returns} onCancel={() => setCancelling(true)} />
          <ReturnPolicy accepted={merchant.returnPolicyAccepted} onSaved={refresh} />
        </div>
      )}

      {merchant && <h2 className="-mb-2 text-lg">غيّر باقتك</h2>}
      {loading && !plans.length ? <Skeleton /> : (
        <section id="plans" className="grid scroll-mt-4 gap-x-4 gap-y-6 pt-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="الباقات المتاحة">
          {plans.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              isMerchant={isMerchant}
              current={plan.id === currentPlanId}
              status={plan.id === currentPlanId ? status : null}
              couriers={fleetCount}
              onCouriers={setCouriers}
              {...(isMerchant ? choice(plan) : {})}
            />
          ))}
        </section>
      )}

      <PlanCompare plans={plans} currentPlanId={currentPlanId} />
      <PlanFaq />

      {choosing && (
        <ChoosePlanDialog
          plan={choosing} current={merchant?.plan} subscription={sub} usage={merchant?.usage}
          couriers={fleetCount} volume={volume} onClose={close}
        />
      )}
      {cancelling && <CancelPlanDialog plan={merchant?.plan} onClose={closeCancel} onDone={afterCancel} />}
      {cancelled && (
        <SuccessAlert title="اشتراكك اتلغى" tone="info" onClose={closeAlert}>
          <p>هنسوّي حسابك ونبعتلك مستحقاتك خلال <b className="text-ink">10 أيام عمل</b>.</p>
          <p>تقدر ترجع تشترك في أي وقت من الباقات.</p>
        </SuccessAlert>
      )}

      <p className="masar-meta">الدفع في النسخة دي تجريبي، مفيش فلوس حقيقية بتتسحب.</p>
    </div>
  );
}
