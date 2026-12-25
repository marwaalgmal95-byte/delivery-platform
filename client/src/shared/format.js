// Money and dates look the same on every screen. The API stores dates in UTC.
const CURRENCY = 'EGP';
const TIMEZONE = 'Africa/Cairo';

export const formatMoney = (n) => `${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${CURRENCY}`;
export const formatDate = (iso) => (iso ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: TIMEZONE }).format(new Date(iso)) : '—');
