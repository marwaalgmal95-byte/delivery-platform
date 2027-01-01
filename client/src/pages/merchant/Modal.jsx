// OWNER: Member 1 — Merchant. Centered dialog for /pricing. Escape or the backdrop closes it, unless busy.
import { useEffect, useRef } from 'react';

export default function Modal({ title, onClose, busy, children }) {
  const panel = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    panel.current?.querySelector('button, [href], input')?.focus();
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [onClose, busy]);

  return (
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="modal-title" className="card max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-b-none p-5 sm:rounded-b-card">
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 id="modal-title" className="text-lg">{title}</h2>
          <button type="button" className="text-muted hover:text-ink" onClick={onClose} disabled={busy} aria-label="اقفل">
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
