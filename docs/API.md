# API Contract v2 (SaaS) — the single source of truth

Base URL (dev): `http://localhost:4000/api` · the React app calls `/api/...` (Vite proxy).
Always go through `client/src/shared/api.js`. Changes to this file go through the Team Leader.

## What changed from v1
| Area | v1 | v2 |
|---|---|---|
| Access | open API | **JWT sign-in**; every merchant only sees its own data (multi-tenant) |
| Orders | 1 customer phone | **2 phones** (`customerPhone`, `customerPhoneAlt`), new status **RETURNED**, fees on delivery |
| Business | — | **plans** (Starter / Growth / Business / Fleet), monthly order limits, simulated checkout |
| New features | — | courier sign-up, vehicle requests, complaints, courier ratings |
| Tracking | `GET /orders/:id` | public **`GET /track/:id`** (no phone numbers) |

## Auth
Send `Authorization: Bearer <token>` (api.js does it for you). Tokens last 7 days.

| Method | Path | Body | Who |
|---|---|---|---|
| POST | `/auth/register` | `{ businessName, name, email, password(≥8), phone, address? }` → new merchant on a 14-day Starter trial | public |
| POST | `/auth/login` | `{ email, password }` → `{ token, user }` | public |
| GET | `/auth/me` | → `{ user, merchant?, courier? }` | signed in |

Demo accounts (password `Demo@1234`): `admin@demo.local`, `merchant1@demo.local` (Growth, accepted return policy), `merchant2@demo.local` (Starter trial), `courier1@demo.local` (motorcycle), `courier2@demo.local` (car), `courier3@demo.local` (quarter truck, offline).

Roles: `admin` (operations) · `merchant` (one tenant) · `courier`. Customers never sign in.

## Order lifecycle
```
CREATED → ASSIGNED → IN_DELIVERY → DELIVERED
   │          │           ├→ DELAYED → IN_DELIVERY / DELIVERED / RETURNED
   │          │           └→ RETURNED   (delivery failed, goods back to the merchant — note required)
   └→ CANCELLED   ASSIGNED → CREATED (courier releases) · ASSIGNED → CANCELLED
```
| To status | Who can set it |
|---|---|
| ASSIGNED | courier (takes it for themself) or admin — only via `/assign` |
| IN_DELIVERY, DELAYED, DELIVERED, RETURNED, CREATED | the assigned courier, or admin |
| CANCELLED | the order's merchant, or admin |

Anything else → `409 INVALID_TRANSITION` with `details.allowed`.

## Fees and returns (team rules)
- Customer pays `deliveryFee` (default 25 `CURRENCY`).
- On **DELIVERED** the order gets `fees = { merchantCommission (plan %), courierPlatformFee (5), courierFeeWaived, … }`.
- On **RETURNED** the platform covers the courier: **+3 fee-free orders** (`courier.feeCredits`). The next deliveries charge 0 until credits run out.
- Merchants who switch on `returnPolicyAccepted` (they take back undelivered goods) get **priority**: their orders appear first in couriers' available list (`priority: true`).
- Couriers see customer phones only after the order is assigned to them.

## Orders
| Method | Path | Body / query | Who |
|---|---|---|---|
| GET | `/orders` | merchant: own orders `?status=` · courier: `?scope=available` (default) or `?scope=mine` · admin: all `?status=&merchantId=&courierId=` | signed in |
| GET | `/orders/:id` | | owner / assigned courier / admin |
| POST | `/orders` | `{ customerName, customerPhone, customerPhoneAlt, address, amount, location?, deliveryFee?, notes? }` (admin adds `merchantId`) | merchant, admin |
| PATCH | `/orders/:id/assign` | courier: no body · admin: `{ courierId }` | courier, admin |
| PATCH | `/orders/:id/status` | `{ status, note? }` — `note` required for RETURNED | see table above |

`POST /orders` returns `402 PLAN_LIMIT_REACHED` when the monthly limit is used up, the trial expired, or the plan was cancelled.

## SaaS: plans and the merchant account
| Method | Path | Body | Who |
|---|---|---|---|
| GET | `/plans` | → `[{ id, name, price, monthlyOrderLimit, commissionPct, features }]` | public |
| GET | `/merchants/me` | → merchant + `subscription` + `usage { ordersThisMonth, monthlyOrderLimit }` | merchant |
| PATCH | `/merchants/me` | `{ name?, phone?, address?, location?, returnPolicyAccepted? }` | merchant |
| POST | `/merchants/me/subscription` | `{ planId, dedicatedCouriers? }` (Fleet needs 1–50) — simulated payment | merchant |
| POST | `/merchants/me/subscription/cancel` | | merchant |
| GET | `/merchants` | all tenants with usage | admin |

| Plan | Price / month | Orders / month | Commission |
|---|---|---|---|
| STARTER | 0 (14-day trial) | 50 | 5% |
| GROWTH | 299 | 500 | 3% |
| BUSINESS | 799 | unlimited | 2% |
| FLEET (couriers as a service, for companies) | 1500 × dedicated couriers | unlimited | 0% |

## Couriers
| Method | Path | Body | Who |
|---|---|---|---|
| GET | `/couriers/me` | → incl. `feeCredits`, `ratingAvg`, `ratingCount`, `vehicleType` | courier |
| PATCH | `/couriers/me/location` | `{ location: { lat, lng } }` | courier |
| PATCH | `/couriers/me/status` | `{ status: AVAILABLE \| OFFLINE }` (not while BUSY) | courier |
| GET | `/couriers/:id/ratings` | | that courier, admin |
| GET | `/couriers?status=` · `/couriers/:id` | | admin |

## Public pages
| Method | Path | Body | Page |
|---|---|---|---|
| GET | `/track/:id` | → status, history, merchantName, courier `{ name, vehicleType, ratingAvg, location }` — no phones | Customer tracking |
| POST | `/track/:id/rating` | `{ phone (one of the 2 order phones), stars 1–5, comment? }` — only after DELIVERED, once | Rate your courier |
| POST | `/courier-applications` | `{ name, email, password, phone, phoneAlt?, city, vehicleType, experienceYears? }` | Join as a courier |
| GET | `/vehicle-requests/pricing` | → base + per-km by vehicle | Request a vehicle |
| POST | `/vehicle-requests` | `{ vehicleType, pickupAddress, dropoffAddress, distanceKm, scheduledAt, cargoDescription, contactName, contactPhone }` → `estimatedPrice` | Request a vehicle |
| POST | `/complaints` | `{ category, message, orderId?, againstRole?, contactName?, contactPhone (required when not signed in) }` | Complaints (customer, merchant, courier) |

`vehicleType`: `bicycle · motorcycle · car · quarter_truck · half_truck` (vehicle requests: motorcycle and up).
Complaint `category`: `DELAY · DAMAGED · BEHAVIOUR · PAYMENT · WRONG_ITEM · OTHER`.

## Operations (admin)
| Method | Path | Body |
|---|---|---|
| GET | `/stats` | → ordersByStatus, couriersByStatus, merchants by plan, **mrr**, openComplaints, pendingApplications, openVehicleRequests |
| GET / PATCH | `/courier-applications` · `/:id` | `{ status: APPROVED \| REJECTED, note? }` — approving creates the courier account |
| GET / PATCH | `/complaints?status=` · `/:id` | `{ status: IN_REVIEW \| RESOLVED \| REJECTED, resolution }` (resolution required to close) |
| GET | `/vehicle-requests?status=` | couriers see OPEN ones for their vehicle + their own |
| PATCH | `/vehicle-requests/:id/assign` · `/:id/status` | courier with the matching vehicle, or admin · `{ status: COMPLETED \| CANCELLED }` |
| GET | `/meta` | all enums, transitions, fees, currency (public) |

## Errors
`{ "error": { "code", "message", "details?" } }` — `details` maps field → message for forms.

| HTTP | code |
|---|---|
| 400 | `VALIDATION_ERROR`, `BAD_JSON` |
| 401 | `UNAUTHORIZED` (sign in / session expired — api.js clears the token) |
| 402 | `PLAN_LIMIT_REACHED` |
| 403 | `FORBIDDEN` (wrong role) |
| 404 | `NOT_FOUND` (also for other tenants' data) |
| 409 | `INVALID_TRANSITION`, `COURIER_UNAVAILABLE`, `EMAIL_TAKEN`, `ALREADY_RATED`, `NOT_DELIVERED`, `VEHICLE_MISMATCH` |
| 500 | `INTERNAL` |
