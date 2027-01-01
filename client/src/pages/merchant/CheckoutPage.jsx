// OWNER: Member 1 — Merchant. /merchant/checkout?plan=<planId>[&couriers=N]: loads the plan and the merchant, then shows Checkout.
import { Navigate, useSearchParams } from 'react-router-dom';
import Checkout from './Checkout.jsx';
import { friendlyError } from './friendlyError.js';
import { FLEET_MAX, FLEET_MIN } from './planCopy.js';
import MerchantShell from './MerchantShell.jsx';
import { usePlans } from './usePlans.js';

export default function CheckoutPage() {
  return <MerchantShell><CheckoutContent /></MerchantShell>;
}

function CheckoutContent() {
  const { plans, merchant, loading, error, refresh } = usePlans();
  const [params] = useSearchParams();
  if (loading) return <div className="card h-96 animate-pulse bg-line/40" aria-busy="true" />;
  if (error) return <div className="card p-5 text-danger" role="alert">{friendlyError(error)} <button type="button" className="font-semibold underline" onClick={refresh}>جرّب تاني</button></div>;
  const plan = plans.find((p) => p.id === params.get('plan'));
  if (!plan || !merchant) return <Navigate to="/pricing" replace />;
  const couriers = Math.min(FLEET_MAX, Math.max(FLEET_MIN, parseInt(params.get('couriers'), 10) || merchant.subscription?.dedicatedCouriers || 1));
  return <Checkout key={plan.id} plan={plan} merchant={merchant} couriers={couriers} />;
}
