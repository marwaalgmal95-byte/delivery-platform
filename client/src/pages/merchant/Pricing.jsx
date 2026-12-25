// OWNER: Member 1 — Merchant (branch: feature/merchant-pricing)
// TODO: Cards from api.plans(); current plan from api.myMerchant(); choose → api.choosePlan(planId, dedicatedCouriers for FLEET); show usage (ordersThisMonth / monthlyOrderLimit) and the return-policy switch (api.updateMyMerchant({ returnPolicyAccepted })).
// API: see client/src/shared/api.js and docs/API.md (v2).
export default function Pricing() {
  return (
    <section>
      <h1>Plans & pricing</h1>
      <p className="hint">Placeholder — Member 1 — Merchant (branch: feature/merchant-pricing) builds this page.</p>
    </section>
  );
}
