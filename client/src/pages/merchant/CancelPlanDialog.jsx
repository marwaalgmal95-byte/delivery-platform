// OWNER: Member 1 — Merchant. Cancel the subscription (POST /merchants/me/subscription/cancel), after
// saying what it means: no new orders, and the merchant's account is settled within 10 working days.
// After it succeeds, onDone closes the dialog and Pricing shows the alert (SuccessAlert).
import { useState } from 'react';
import { api } from '../../shared/api.js';
import { friendlyError } from './friendlyError.js';
import Modal from './Modal.jsx';
import { copyFor } from './planCopy.js';

export default function CancelPlanDialog({ plan, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function cancel() {
    setBusy(true); setError(null);
    try {
      await api.cancelPlan();
      onDone();
    } catch (e) {
      setError(friendlyError(e.message));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`إلغاء باقة ${plan ? copyFor(plan).name : ''}`} onClose={onClose} busy={busy}>
      <div className="grid gap-4">
        <p>متأكد إنك عايز تلغي اشتراكك؟</p>
        <ul className="grid gap-2 rounded-btn bg-danger-soft p-3 text-sm">
          <li className="flex gap-2"><i className="bi bi-x-circle mt-0.5 text-danger" aria-hidden="true" />مش هتقدر تعمل طلبات جديدة من وقت الإلغاء.</li>
          <li className="flex gap-2"><i className="bi bi-truck mt-0.5 text-muted" aria-hidden="true" />الطلبات اللي مع المناديب دلوقتي هتكمل عادي.</li>
          <li className="flex gap-2"><i className="bi bi-wallet2 mt-0.5 text-muted" aria-hidden="true" />حسابك بيتسوّى ومستحقاتك بتوصلك خلال 10 أيام عمل.</li>
        </ul>
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn btn-masar-outline" onClick={onClose} disabled={busy}>لأ، خليه</button>
          <button type="button" className="btn bg-danger text-white hover:opacity-90" onClick={cancel} disabled={busy}>{busy ? 'بنلغي…' : 'أيوه، الغي الاشتراك'}</button>
        </div>
      </div>
    </Modal>
  );
}
