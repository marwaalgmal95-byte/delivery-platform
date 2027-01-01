// OWNER: Member 1 — Merchant. The return-policy switch (PATCH /merchants/me { returnPolicyAccepted }).
// Merchants who take back undelivered goods get priority: couriers see their orders first.
import { useState } from 'react';
import { api } from '../../shared/api.js';
import { friendlyError } from './friendlyError.js';

export default function ReturnPolicy({ accepted, onSaved }) {
  const [on, setOn] = useState(Boolean(accepted));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null); // { ok, text }

  async function toggle() {
    const next = !on;
    setOn(next); setBusy(true); setNote(null);
    try {
      await api.updateMyMerchant({ returnPolicyAccepted: next });
      setNote({ ok: true, text: next ? 'اتفعّلت. طلباتك هتظهر الأول عند المناديب.' : 'اتقفلت.' });
      onSaved?.();
    } catch (e) {
      setOn(!next);
      setNote({ ok: false, text: friendlyError(e.message) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card grid content-start gap-3 p-5" aria-labelledby="return-policy">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="return-policy" className="text-base">سياسة المرتجعات</h2>
          <p className="masar-meta mt-0.5">اختياري، ومش مرتبط بالباقة</p>
        </div>
        <button
          type="button" role="switch" aria-checked={on} aria-labelledby="return-policy" onClick={toggle} disabled={busy}
          className={`relative h-7 w-12 flex-none rounded-full transition-colors disabled:opacity-60 ${on ? 'bg-success' : 'bg-line'}`}
        >
          <span className={`absolute top-1 size-5 rounded-full bg-white shadow transition-[inset-inline-start] ${on ? 'start-6' : 'start-1'}`} />
        </button>
      </div>
      <ul className="grid gap-2 text-sm">
        <li className="flex items-start gap-2"><i className="bi bi-arrow-return-left mt-0.5 text-muted" aria-hidden="true" />لو الطلب ماتسلّمش، بتستلم بضاعتك تاني من المندوب.</li>
        <li className="flex items-start gap-2"><i className="bi bi-lightning-charge mt-0.5 text-warning" aria-hidden="true" />في المقابل طلباتك بتظهر <span className="font-semibold">الأول</span> عند المناديب، فبتتشال أسرع.</li>
      </ul>
      {note && <p className={`text-sm ${note.ok ? 'text-success' : 'text-danger'}`} role="status">{note.text}</p>}
    </section>
  );
}
