// Shared API client. Use these functions instead of calling fetch directly,
// so field names and URLs stay identical across the four parts.
const BASE = import.meta.env.VITE_API_URL || '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.error?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.details = data?.error?.details;
    throw err;
  }
  return data;
}

const qs = (params = {}) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  return s ? `?${s}` : '';
};

export const api = {
  health: () => request('/health'),
  stats: () => request('/stats'),
  listOrders: (filter) => request(`/orders${qs(filter)}`), // { status, merchantId, courierId }
  getOrder: (id) => request(`/orders/${id}`),
  createOrder: (order) => request('/orders', { method: 'POST', body: order }),
  assignOrder: (id, courierId) => request(`/orders/${id}/assign`, { method: 'PATCH', body: { courierId } }),
  updateStatus: (id, status, note) => request(`/orders/${id}/status`, { method: 'PATCH', body: { status, note } }),
  listCouriers: (filter) => request(`/couriers${qs(filter)}`),
  getCourier: (id) => request(`/couriers/${id}`),
  updateCourierLocation: (id, location) => request(`/couriers/${id}/location`, { method: 'PATCH', body: { location } }),
  updateCourierStatus: (id, status) => request(`/couriers/${id}/status`, { method: 'PATCH', body: { status } }),
  listMerchants: () => request('/merchants'),
};
