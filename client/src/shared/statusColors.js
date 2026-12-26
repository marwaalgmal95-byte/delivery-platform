// One color and one Arabic name per status, on every screen, chart and map.
// color = dots, charts, markers · soft + text = badges
export const STATUS = {
  CREATED: { label: 'جديد', color: '#F59E0B', soft: '#FEF3C7', text: '#854D0E' }, // waiting for a courier
  ASSIGNED: { label: 'مع المندوب', color: '#8B5CF6', soft: '#EDE9FE', text: '#5B21B6' },
  IN_DELIVERY: { label: 'في الطريق', color: '#2596BE', soft: '#E0F2FE', text: '#0B5570' },
  DELIVERED: { label: 'اتسلّم', color: '#10B981', soft: '#D1FAE5', text: '#065F46' },
  DELAYED: { label: 'متأخر', color: '#EF4444', soft: '#FEE2E2', text: '#991B1B' },
  RETURNED: { label: 'مرتجع', color: '#64748B', soft: '#CBD5E1', text: '#1E2530' },
  CANCELLED: { label: 'ملغي', color: '#CBD5E1', soft: '#F1F5F9', text: '#475569' },
};
export const STATUS_COLORS = Object.fromEntries(Object.entries(STATUS).map(([k, v]) => [k, v.color]));
export const statusLabel = (s) => STATUS[s]?.label || s;
