// Shared API client (API v2). Use these functions instead of calling fetch directly,
// so field names, URLs and auth stay identical across the four parts.
const BASE = import.meta.env.VITE_API_URL || '/api';
const TOKEN_KEY = 'wasel.token';
const USER_KEY = 'wasel.user';

// ---- session (JWT in localStorage; wrapped because storage can throw) ----
export const session = {
  get token() { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  get user() { try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch { return null; } },
  save(token, user) { try { localStorage.setItem(TOKEN_KEY, token); localStorage.setItem(USER_KEY, JSON.stringify(user)); } catch { /* ignore */ } },
  clear() { try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); } catch { /* ignore */ } },
};

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (session.token) headers.Authorization = `Bearer ${session.token}`;
  const res = await fetch(`${BASE}${path}`, { ...options, headers, body: options.body ? JSON.stringify(options.body) : undefined });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401) session.clear();
    const err = new Error(data?.error?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data?.error?.code; // e.g. VALIDATION_ERROR, PLAN_LIMIT_REACHED, INVALID_TRANSITION
    err.details = data?.error?.details; // field -> message, for forms
    throw err;
  }
  return data;
}

const qs = (params = {}) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '')).toString();
  return s ? `?${s}` : '';
};
const send = (method) => (path, body) => request(path, { method, body });
const post = send('POST');
const patch = send('PATCH');

export const api = {
  // public
  health: () => request('/health'),
  meta: () => request('/meta'),
  plans: () => request('/plans'),
  track: (orderId) => request(`/track/${orderId}`),
  trackVehicle: (token) => request(`/track/vehicle/${token}`), // the link from requestVehicle().trackingPath
  rateDelivery: (orderId, { phone, stars, comment }) => post(`/track/${orderId}/rating`, { phone, stars, comment }),
  applyAsCourier: (form) => post('/courier-applications', form),
  vehiclePricing: () => request('/vehicle-requests/pricing'),
  requestVehicle: (form) => post('/vehicle-requests', form),
  fileComplaint: (form) => post('/complaints', form),

  // auth
  async login(email, password) { const r = await post('/auth/login', { email, password }); session.save(r.token, r.user); return r.user; },
  async register(form) { const r = await post('/auth/register', form); session.save(r.token, r.user); return r; },
  logout: () => session.clear(),
  me: () => request('/auth/me'),

  // orders (merchant / courier / admin)
  listOrders: (filter) => request(`/orders${qs(filter)}`), // { status, scope: 'available' | 'mine' }
  getOrder: (id) => request(`/orders/${id}`),
  createOrder: (order) => post('/orders', order), // needs customerPhone AND customerPhoneAlt
  acceptOrder: (id) => patch(`/orders/${id}/assign`), // courier takes it
  assignOrder: (id, courierId) => patch(`/orders/${id}/assign`, { courierId }), // admin
  updateStatus: (id, status, note, code) => patch(`/orders/${id}/status`, { status, note, code }), // RETURNED needs a note; code only if meta.requireDeliveryCode
  dispatchOrder: (id) => post(`/orders/${id}/dispatch`), // merchant / admin: nearest courier
  setReturnFault: (id, fault) => patch(`/orders/${id}/return-fault`, { fault }), // admin: merchant | courier | customer
  confirmOrder: (id) => patch(`/orders/${id}/confirm`), // courier says yes to an automatic offer before order.dispatch.respondBy
  quoteOrder: (location) => post('/orders/quote', { location }), // merchant: { deliveryFee, distanceKm, currency }
  dispatchCandidates: (id) => request(`/orders/${id}/candidates`), // admin

  // merchant account & SaaS plan
  myMerchant: () => request('/merchants/me'),
  updateMyMerchant: (fields) => patch('/merchants/me', fields), // e.g. { returnPolicyAccepted: true }
  choosePlan: (planId, dedicatedCouriers) => post('/merchants/me/subscription', { planId, dedicatedCouriers }),
  cancelPlan: () => post('/merchants/me/subscription/cancel'),
  myBalance: () => request('/merchants/me/balance'), // { due, entries, currency }
  myComplaints: () => request('/complaints/mine'),
  myFeedback: () => request('/merchants/me/feedback'), // { rating, delivered, against, items }: reviewed customer complaints

  // merchant's store. Send createOrder({ items: [{ productId, qty }] }) and the server adds up the amount and takes the stock.
  products: () => request('/products'),
  addProduct: (p) => post('/products', p), // { name, price, stock?, category? }; stock null = not counted
  updateProduct: (id, fields) => patch(`/products/${id}`, fields),
  removeProduct: (id) => request(`/products/${id}`, { method: 'DELETE' }),

  // merchant ↔ operations messages
  supportThreads: (filter) => request(`/support${qs(filter)}`), // merchant: own; admin: all. { status, type }
  startSupport: (form) => post('/support', form), // merchant: { type: 'COMPLAINT' | 'ORDER' | 'QUESTION', message, orderId? }
  replySupport: (id, message) => post(`/support/${id}/messages`, { message }),
  readSupport: (id) => post(`/support/${id}/read`),
  setSupportStatus: (id, status) => patch(`/support/${id}`, { status }), // admin: OPEN | CLOSED

  // courier
  myCourier: () => request('/couriers/me'), // incl. cashOnHand, maxCashOnHand
  setMyLocation: (location) => patch('/couriers/me/location', { location }),
  setMyAvailability: (status) => patch('/couriers/me/status', { status }), // AVAILABLE | OFFLINE
  courierRatings: (courierId) => request(`/couriers/${courierId}/ratings`),
  vehicleJobs: () => request('/vehicle-requests'),
  takeVehicleJob: (id) => patch(`/vehicle-requests/${id}/assign`),
  finishVehicleJob: (id, status) => patch(`/vehicle-requests/${id}/status`, { status }),
  releaseVehicleJob: (id) => patch(`/vehicle-requests/${id}/release`), // courier puts an assigned job back in the pool

  // admin / operations
  stats: () => request('/stats'),
  listCouriers: (filter) => request(`/couriers${qs(filter)}`),
  settleCourier: (courierId, receivedAmount, note) => post(`/couriers/${courierId}/settlements`, { receivedAmount, note }),
  ledger: (filter) => request(`/ledger${qs(filter)}`), // { orderId, courierId, merchantId, type }
  ledgerSummary: () => request('/ledger/summary'),
  reverseEntry: (id, reason) => post(`/ledger/${encodeURIComponent(id)}/reverse`, { reason }),
  merchantStandings: () => request('/merchants/standings'), // merchants below 100 points
  reinstateMerchant: (id, note) => post(`/merchants/${id}/reinstate`, { note }),
  listMerchants: () => request('/merchants'),
  applications: (status) => request(`/courier-applications${qs({ status })}`),
  reviewApplication: (id, status, note) => patch(`/courier-applications/${id}`, { status, note }),
  vehicleRequests: (status) => request(`/vehicle-requests${qs({ status })}`),
  complaints: (status) => request(`/complaints${qs({ status })}`),
  resolveComplaint: (id, status, resolution, fault) => patch(`/complaints/${id}`, { status, resolution, fault }),
};
