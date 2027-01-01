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
| Tracking | `GET /orders/:id` | public **`GET /track/:token`** (no phone numbers) |

## Auth
Send `Authorization: Bearer <token>` (api.js does it for you). Tokens last 7 days.

| Method | Path | Body | Who |
|---|---|---|---|
| POST | `/auth/register` | `{ businessName, name, email, password(≥8), phone, governorate, address?, location? }` → new merchant on a 14-day Starter trial | public |
| POST | `/auth/login` | `{ email, password }` → `{ token, user }` | public |
| GET | `/auth/me` | → `{ user, merchant?, courier? }` | signed in |

Demo accounts (password `Demo@1234`): `admin@demo.local` · merchants `merchant1`–`merchant20@demo.local` (1, 2, 7, 8 Cairo · 3, 9–11 Alexandria · 4, 12–14 Port Said · 5, 15–17 Sharqia · 6, 18–20 Luxor) · couriers `courier1`–`courier20@demo.local` (1–3, 12 Cairo · 4, 5, 13, 14 Alexandria · 6, 7, 15, 16 Port Said · 8, 9, 17, 18 Sharqia · 10, 11, 19, 20 Luxor).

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

| From → to | Condition | Money |
|---|---|---|
| CREATED → ASSIGNED | courier AVAILABLE and below the cash limit; the first one wins | — |
| CREATED / ASSIGNED → CANCELLED | before the courier leaves with the goods | none |
| ASSIGNED → CREATED | courier releases; automatic dispatch skips them for this order | none |
| ASSIGNED → IN_DELIVERY | goods picked up from the merchant | — |
| IN_DELIVERY / DELAYED → DELIVERED | 4-digit customer code when `requireDeliveryCode` is on (off by default) | one ledger entry |
| IN_DELIVERY / DELAYED → RETURNED | reason required; goods go back to the merchant | `returnFee` on the merchant (default 0) |

Every change checks that nobody changed the order first. If someone did: `409 ORDER_CHANGED` (or `ORDER_TAKEN` on accept) → refresh. The courier who loses an accept race may also get `404`, because the order left their list.

## Automatic dispatch
`POST /orders/:id/dispatch` (merchant, admin) gives the order to the **nearest** courier (Haversine from the merchant's location). Left out: in another governorate, not AVAILABLE, location older than 120 s, at the cash limit, or released this order before. After 5 attempts, or when nobody fits → `409 DISPATCH_ESCALATED`, and the order counts in `stats.escalatedOrders`. Couriers can still accept it by hand.
The chosen courier has 60 s to answer: `order.dispatch.respondBy` is the deadline for the countdown bar, and `PATCH /orders/:id/confirm` (courier) accepts. No answer → the order goes to the next courier, and the first one is skipped. Too late → `409 OFFER_EXPIRED` or `404`. Orders a courier takes by hand have no deadline (`respondBy` is null).
`GET /orders/:id/candidates` (admin) → `{ candidates: [{ courierId, name, distanceKm }], excluded: [{ courierId, reason }] }`.

## Money ledger
Append-only: no edit, no delete. Amounts in `lines` are whole minor units (piastres) and add up to 0. The entry `id` is the idempotency key. Mistakes are fixed with a reversal.

| Method | Path | Body | Who |
|---|---|---|---|
| GET | `/ledger?orderId=&courierId=&merchantId=&type=` | | admin |
| GET | `/ledger/summary` | → `accounts`, `cashByCourier`, `balanced` | admin |
| POST | `/ledger/:id/reverse` | `{ reason }` (URL-encode the id) | admin |
| POST | `/ledger/reconcile` | posts entries missing after a crash; safe to repeat | admin |
| POST | `/couriers/:id/settlements` | `{ receivedAmount, note }` — always settles all the cash; `note` required on a shortage or surplus | admin |
| GET | `/merchants/me/balance` | → `{ due, currency }` what the platform owes the merchant | merchant |

A courier holding `maxCashOnHand` (3000) or more gets `409 CASH_LIMIT_REACHED` on accept until settled. `GET /couriers/me` returns `cashOnHand` and `maxCashOnHand`.

## Fees and returns (team rules)
- Customer pays `deliveryFee`. The server sets it: 25 for the first 5 km from the merchant (straight line), then 3 for each started km. Without a map point it is 25. Merchants preview it with `POST /orders/quote { location }` → `{ deliveryFee, distanceKm, currency }`; only an admin can override it.
- On **DELIVERED** the order gets `fees = { merchantCommission (plan %), courierPlatformFee (5), courierFeeWaived, … }`.
- On **RETURNED** the platform covers the courier: **+3 fee-free orders** (`courier.feeCredits`). The next deliveries charge 0 until credits run out.
- Merchants who switch on `returnPolicyAccepted` (they take back undelivered goods) get **priority**: their orders appear first in couriers' available list (`priority: true`).
- Couriers see customer phones only after the order is assigned to them.
- **Vehicle jobs**: the platform takes `vehicleCommissionPct` (10% by default, `VEHICLE_COMMISSION_PCT`) of the estimated price. It is worked out when the request is created and kept on it as `commission`, with `courierNet = estimatedPrice − commission`, so an old job keeps the rate it was quoted with. It shows on the courier's job card and never on the customer's page.

## Orders
| Method | Path | Body / query | Who |
|---|---|---|---|
| GET | `/orders` | merchant: own orders `?status=` · courier: `?scope=available` (default) or `?scope=mine` · admin: all `?status=&governorate=&merchantId=&courierId=` | signed in |
| GET | `/orders/:id` | | owner / assigned courier / admin |
| POST | `/orders` | `{ customerName, customerPhone, customerPhoneAlt, address, amount, location?, notes? }` (admin adds `merchantId`, `deliveryFee?`) | merchant, admin |
| PATCH | `/orders/:id/assign` | courier: no body · admin: `{ courierId }` | courier, admin |
| PATCH | `/orders/:id/status` | `{ status, note? }` — `note` required for RETURNED | see table above |
| PATCH | `/orders/:id/return-fault` | `{ fault: merchant \| courier \| customer }` — RETURNED orders only. `courier` returns are not counted in the merchant's plan | admin |

For couriers, `GET /orders` and `GET /orders/:id` add `pickup: { name, address, location }`. The cash to collect is `amount + deliveryFee`.

`POST /orders` returns `402 PLAN_LIMIT_REACHED` when the monthly limit is used up, the trial expired, or the plan was cancelled.

## SaaS: plans and the merchant account
| Method | Path | Body | Who |
|---|---|---|---|
| GET | `/plans` | → `[{ id, name, price, monthlyOrderLimit, commissionPct, features }]` | public |
| GET | `/merchants/me` | → merchant + `subscription` + `usage { ordersThisMonth, monthlyOrderLimit }` | merchant |
| PATCH | `/merchants/me` | `{ name?, phone?, address?, location?, returnPolicyAccepted? }` | merchant |
| GET | `/merchants/standings` | merchants below 100 points, lowest first | admin |
| POST | `/merchants/:id/reinstate` | `{ note }` — lifts a suspension, probation or closure; the merchant returns with at least 61 points | admin |
| POST | `/merchants/me/subscription` | `{ planId, dedicatedCouriers? }` (Fleet needs 1–50) — simulated payment | merchant |
| POST | `/merchants/me/subscription/cancel` | | merchant |
| GET | `/merchants` | all tenants with usage | admin |

| Plan | Price / month | Orders / month | Commission |
|---|---|---|---|
| STARTER | 0 (14-day trial) | 50 | 5% |
| GROWTH | 299 | 500 | 3% |
| BUSINESS | 799 | 1,000 | 2% |
| FLEET (couriers as a service, for companies) | 1500 × dedicated couriers | unlimited | 0% |

## Merchant's store (products)

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/products` | | The signed-in merchant's products. Admin: `?merchantId=` |
| POST | `/products` | `{ name, price, stock?, category? }` | No `stock` = not counted, always available |
| PATCH | `/products/:id` | any of the same fields | `stock: null` stops counting |
| DELETE | `/products/:id` | | Hidden; old orders keep their lines |

`POST /orders` also takes `items: [{ productId, qty }]` in place of `amount`. The server adds up the amount from the store's prices, takes the stock, and keeps `order.items` (`name`, `price`, `qty`). Too little stock → 409 `OUT_OF_STOCK` with `details: { productId, name, left }`. Cancelling puts the stock back; a returned order does not, because the goods may be spoiled.

## Merchant ↔ operations messages

| Method | Path | Body | Who |
|---|---|---|---|
| GET | `/support?status=&type=` | | Merchant: own. Admin: all, with `merchantName`. Each has `messages[]` and `unread` |
| POST | `/support` | `{ type: COMPLAINT \| ORDER \| QUESTION, message, orderId? }` | Merchant |
| POST | `/support/:id/messages` | `{ message }` | Both. Status becomes `ANSWERED` (operations) or `OPEN` (merchant) |
| POST | `/support/:id/read` | | Both: clears `unread` |
| PATCH | `/support/:id` | `{ status: OPEN \| CLOSED }` | Admin |

`GET /stats` has `unreadMessages`.

## Merchant's rating

`GET /merchants/me/feedback` → `{ rating, delivered, against, items }`. Items are customer complaints operations closed with a `fault` (`merchant`, `courier`, `customer`, `platform`). Rating = 5 × (1 − merchant-fault complaints ÷ delivered orders); `null` with no delivered orders.

## Couriers
| Method | Path | Body | Who |
|---|---|---|---|
| GET | `/couriers/me` | → incl. `feeCredits`, `ratingAvg`, `ratingCount`, `vehicleType` | courier |
| PATCH | `/couriers/me/location` | `{ location: { lat, lng } }` | courier |
| PATCH | `/couriers/me/status` | `{ status: AVAILABLE \| OFFLINE }` (not while BUSY) | courier |
| GET | `/couriers/:id/ratings` | | that courier, admin |
| GET | `/couriers?status=&governorate=` · `/couriers/:id` | | admin |

## Public pages
| Method | Path | Body | Page |
|---|---|---|---|
| GET | `/track/:token` | the secret link from `order.trackingPath` (not the order id; demo orders `ord-1001`…`ord-1017` keep short links; expires after 30 days) → status, history, merchantName, courier `{ name, vehicleType, ratingAvg, location }` — no phones | Customer tracking |
| GET | `/track/vehicle/:token` | the secret link from `vehicleRequest.trackingPath` (not the request id; expires after `trackingDays`) → status, vehicleType, pickup/dropoff addresses + points, scheduledAt, cargoDescription, estimatedPrice, `assignedAt`/`closedAt`, and `courier { name, vehicleType, ratingAvg, location }` once the job is taken — no phones, no commission | Follow a vehicle job |
| POST | `/track/:token/rating` | `{ phone (one of the 2 order phones), stars 1–5, comment? }` — only after DELIVERED, once | Rate your courier |
| POST | `/courier-applications` | `{ name, email, password, phone, phoneAlt?, governorate, city?, vehicleType, experienceYears? }` | Join as a courier |
| GET | `/vehicle-requests/pricing` | → base + per-km by vehicle, and `commissionPct` | Request a vehicle |
| POST | `/vehicle-requests` | `{ vehicleType, pickupAddress, dropoffAddress, distanceKm, scheduledAt, cargoDescription, contactName, contactPhone, governorate?, pickupLocation?, dropoffLocation? }` → `estimatedPrice`, `commission`, `courierNet`, `trackingPath` (the customer's link) | Request a vehicle |
| POST | `/complaints` | `{ category, message, orderId?, againstRole?, contactName?, contactPhone (required when not signed in) }` | Complaints (customer, merchant, courier) |

`vehicleType`: `bicycle · motorcycle · car · quarter_truck · half_truck` (vehicle requests: motorcycle and up).
Complaint `category`: `DELAY · DAMAGED · BEHAVIOUR · PAYMENT · WRONG_ITEM · OTHER`.

## Operations (admin)
| Method | Path | Body |
|---|---|---|
| GET | `/stats` | → ordersByStatus, `byGovernorate [{ id, name, orders, delivered, merchants, availableCouriers }]`, couriersByStatus, merchants by plan, **mrr**, openComplaints, pendingApplications, openVehicleRequests |
| GET / PATCH | `/courier-applications` · `/:id` | `{ status: APPROVED \| REJECTED, note? }` — approving creates the courier account |
| GET / PATCH | `/complaints?status=` · `/:id` | `{ status: IN_REVIEW \| RESOLVED \| REJECTED, resolution, fault? }` (resolution required to close) |
| GET | `/vehicle-requests?status=` | couriers see OPEN ones for their vehicle + their own |
| PATCH | `/vehicle-requests/:id/release` | the courier gives an assigned job back (ASSIGNED → OPEN) |
| PATCH | `/vehicle-requests/:id/assign` · `/:id/status` | courier with the matching vehicle, or admin · `{ status: COMPLETED \| CANCELLED }`. A courier on a delivery order gets `409 COURIER_ON_DELIVERY`, and one on a vehicle job gets `409 COURIER_ON_VEHICLE_JOB` on a delivery order — one courier, one job |
| GET | `/meta` | all enums, transitions, fees, currency (public) |

## Governorates
`CAIRO` القاهرة · `ALEXANDRIA` الإسكندرية · `PORT_SAID` بورسعيد · `SHARQIA` الشرقية · `LUXOR` الأقصر (`GET /meta` → `governorates`, with map centers).
Merchants and couriers pick one at sign-up (required). An order takes its merchant's governorate, and only couriers of that governorate see it, accept it or get it from dispatch (`409 OTHER_GOVERNORATE`).

## Dates and currency
The API stores and returns UTC. Show dates and money with `client/src/shared/format.js` (Africa/Cairo, EGP).

## Errors
`{ "error": { "code", "message", "details?" } }` — `details` maps field → message for forms.

| HTTP | code |
|---|---|
| 400 | `VALIDATION_ERROR`, `BAD_JSON` |
| 401 | `UNAUTHORIZED` (sign in / session expired — api.js clears the token) |
| 402 | `PLAN_LIMIT_REACHED` |
| 403 | `FORBIDDEN` (wrong role) |
| 404 | `NOT_FOUND` (also for other tenants' data) |
| 409 | `INVALID_TRANSITION`, `COURIER_UNAVAILABLE`, `COURIER_ON_DELIVERY`, `COURIER_ON_VEHICLE_JOB`, `ORDER_TAKEN`, `ORDER_CHANGED`, `OFFER_EXPIRED`, `OTHER_GOVERNORATE`, `CASH_LIMIT_REACHED`, `DISPATCH_ESCALATED`, `PICKUP_LOCATION_MISSING`, `CODE_LOCKED`, `NOTHING_TO_SETTLE`, `ALREADY_SETTLED`, `ALREADY_REVERSED`, `NOT_REVERSIBLE`, `EMAIL_TAKEN`, `TOO_MANY_ATTEMPTS` (429: 30 wrong passwords for one account in 15 minutes), `ALREADY_RATED`, `NOT_DELIVERED`, `VEHICLE_MISMATCH` |
| 500 | `INTERNAL` |
