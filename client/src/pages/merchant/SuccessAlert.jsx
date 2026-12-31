// OWNER: Member 1 — Merchant. A SweetAlert-style popup: big icon, title, text and an «تمام» button.
// It closes by itself after 5 seconds (the bar at the bottom shows the time left); hovering pauses it.
import { useEffect, useRef, useState } from 'react';

export const ALERT_MS = 5000;

const TONES = {
  success: { icon: 'bi-check-circle-fill', color: 'text-success', bar: 'bg-success' },
  info: { icon: 'bi-info-circle-fill', color: 'text-info', bar: 'bg-info' },
};

export default function SuccessAlert({ title, children, tone = 'success', onClose }) {
  const [paused, setPaused] = useState(false);
  const left = useRef(ALERT_MS);
  const button = useRef(null);
  const t = TONES[tone] || TONES.success;

  useEffect(() => { button.current?.focus(); }, []);

  // Count down only while not paused; the remaining time survives a pause.
  useEffect(() => {
    if (paused) return undefined;
    const started = Date.now();
    const timer = setTimeout(onClose, left.current);
    return () => { clearTimeout(timer); left.current -= Date.now() - started; };
  }, [paused, onClose]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/40 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        role="alertdialog" aria-modal="true" aria-labelledby="alert-title" aria-describedby="alert-text"
        className="masar-alert card relative w-full max-w-sm overflow-hidden p-6 text-center"
        onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      >
        <i className={`bi ${t.icon} ${t.color} masar-alert-icon block text-6xl`} aria-hidden="true" />
        <h2 id="alert-title" className="mt-3 text-xl">{title}</h2>
        <div id="alert-text" className="mt-2 grid gap-1 text-muted">{children}</div>
        <button ref={button} type="button" className="btn btn-masar-primary mt-5 min-w-28" onClick={onClose}>تمام</button>
        <p className="masar-meta mt-2">{paused ? 'واقفة طول ما الماوس عليها' : 'هتقفل لوحدها بعد 5 ثواني'}</p>
        <span
          className={`absolute bottom-0 start-0 h-1 ${t.bar}`}
          style={{ animation: `masar-alert-bar ${ALERT_MS}ms linear forwards`, animationPlayState: paused ? 'paused' : 'running' }}
          aria-hidden="true"
        />
      </div>
      <style>{`
        @keyframes masar-alert-bar { from { width: 100%; } to { width: 0%; } }
        @keyframes masar-alert-in { from { opacity: 0; transform: scale(.9); } to { opacity: 1; transform: scale(1); } }
        @keyframes masar-alert-pop { 0% { transform: scale(0); } 60% { transform: scale(1.15); } 100% { transform: scale(1); } }
        .masar-alert { animation: masar-alert-in .2s ease-out; }
        .masar-alert-icon { animation: masar-alert-pop .45s ease-out; }
        @media (prefers-reduced-motion: reduce) { .masar-alert, .masar-alert-icon { animation: none; } }
      `}</style>
    </div>
  );
}
