// OWNER: Member 1 — Merchant. Copy the customer's tracking link, or send it on WhatsApp with the
// time of every stage (real once reached, estimated before).
// The link is order.trackingPath (a secret token). Never build it from the order id: that returns 404.
import { useState } from 'react';
import { whatsappMessage } from './orderTiming.js';

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, or a page not served over https
    const t = document.createElement('textarea');
    t.value = text;
    t.style.position = 'fixed';
    t.style.opacity = '0';
    document.body.appendChild(t);
    t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  }
}

// WhatsApp wants the number with the country code and no leading 0: 01012345678 → 201012345678 (Egypt).
function waNumber(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) return d.slice(2);
  if (d.startsWith('0')) return `20${d.slice(1)}`;
  return d;
}

export default function ShareButtons({ order, merchantName, sla, withWhatsApp }) {
  const [state, setState] = useState('idle'); // idle | copied | failed
  if (!order.trackingPath) return null;
  const url = `${window.location.origin}${order.trackingPath}`;
  const wa = `https://wa.me/${waNumber(order.customerPhone)}?text=${encodeURIComponent(whatsappMessage(order, merchantName, url, sla))}`;

  async function copy() {
    setState((await copyText(url)) ? 'copied' : 'failed');
    setTimeout(() => setState('idle'), 2000);
  }

  return (
    <div className="flex items-center justify-end gap-1.5">
      <button type="button" className="btn btn-masar-outline min-h-9 px-2.5 whitespace-nowrap" onClick={copy} title={url} aria-label="انسخ لينك التتبع">
        <i className={`bi ${state === 'copied' ? 'bi-check2 text-success' : 'bi-link-45deg'}`} aria-hidden="true" />
        {state === 'copied' ? 'اتنسخ' : state === 'failed' ? 'ماتنسخش' : 'اللينك'}
        <span className="sr-only" aria-live="polite">{state === 'copied' ? 'لينك التتبع اتنسخ' : ''}</span>
      </button>
      {withWhatsApp && (
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          className="btn min-h-9 border border-success px-2.5 text-success hover:bg-success-soft"
          title="ابعت اللينك والمواعيد للعميل على واتساب"
        >
          <i className="bi bi-whatsapp text-base" aria-hidden="true" />
          <span className="sr-only">ابعت على واتساب</span>
        </a>
      )}
    </div>
  );
}
