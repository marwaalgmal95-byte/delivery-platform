// OWNER: Member 1 — Merchant. Arabic text for errors the merchant can't act on in English.
// shared/api.js gives "Request failed (502)" when the server is down or asleep, and the browser
// gives "Failed to fetch" with no connection; the API's own messages (e.g. validation) pass through.
export function friendlyError(message) {
  const m = String(message || '');
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'مفيش اتصال بالإنترنت أو بالسيرفر. اتأكد من النت وجرّب تاني.';
  if (/Request failed \(5\d\d\)/.test(m)) return 'مش قادرين نوصل للسيرفر دلوقتي. لو أول مرة تفتح النهارده استنى دقيقة ودوس تحديث.';
  if (/Request failed \(401\)/.test(m)) return 'انتهت جلستك. ادخل تاني.';
  return m;
}
