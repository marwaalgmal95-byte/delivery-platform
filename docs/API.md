# API Contract (v1) — the single source of truth

Base URL (dev): `http://localhost:4000/api` — the React app calls `/api/...` (proxied by Vite).
Use `client/src/shared/api.js`; do not invent new field names. Changes to this file go through the Team Leader.

## Order statuses
```
CREATED → ASSIGNED → IN_DELIVERY → DELIVERED
                 ↘ CANCELLED / DELAYED when needed
```
| From | Allowed next (via `PATCH /status`) |
|---|---|
| CREATED | CANCELLED (→ ASSIGNED only via `/assign`) |
| ASSIGNED | IN_DELIVERY, CREATED (courier rejects), CANCELLED |
| IN_DELIVERY | DELIVERED, DELAYED, CANCELLED |
| DELAYED | IN_DELIVERY, DELIVERED, CANCELLED |
| DELIVERED / CANCELLED | — (final) |

Courier statuses: `AVAILABLE`, `BUSY`, `OFFLINE`. Assigning makes the courier `BUSY`; DELIVERED / CANCELLED / reject makes them `AVAILABLE` again.

## Data shapes
```jsonc
// Order
{
  "id": "ord-1001",
  "merchantId": "m1",
  "customerName": "Sara Mohammed",
  "customerPhone": "0540000001",
  "address": "Al Malqa, Riyadh",
  "location": { "lat": 24.8012, "lng": 46.6201 },   // optional
  "amount": 85,
  "notes": "",
  "status": "CREATED",
  "courierId": null,
  "history": [{ "status": "CREATED", "at": "2026-12-18T16:00:00.000Z", "note": "Order created" }],
  "createdAt": "ISO date",
  "updatedAt": "ISO date"
}
// Courier
{ "id": "c1", "name": "Ahmed Ali", "phone": "0550000001", "status": "AVAILABLE", "location": { "lat": 24.70, "lng": 46.68 }, "updatedAt": "ISO date" }
// Merchant
{ "id": "m1", "name": "Al Noor Restaurant", "phone": "0500000001", "address": "Olaya St, Riyadh", "location": { "lat": 24.69, "lng": 46.68 } }
```

## Endpoints
| Method | Path | Body | Used by |
|---|---|---|---|
| GET | `/health` | — | all |
| GET | `/stats` | — | Operations |
| GET | `/meta/statuses` | — | all |
| GET | `/orders?status=&merchantId=&courierId=` | — | all (newest update first) |
| GET | `/orders/:id` | — | Customer |
| POST | `/orders` | `{ merchantId, customerName, customerPhone, address, amount, location?, notes? }` | Merchant |
| PATCH | `/orders/:id/assign` | `{ courierId }` | Courier |
| PATCH | `/orders/:id/status` | `{ status, note? }` | Courier, Operations |
| GET | `/couriers?status=` | — | Operations |
| GET | `/couriers/:id` | — | Courier |
| PATCH | `/couriers/:id/location` | `{ location: { lat, lng } }` | Courier |
| PATCH | `/couriers/:id/status` | `{ status }` | Courier |
| GET | `/merchants` | — | Merchant |

## Errors
All errors return `{ "error": { "code", "message", "details?" } }`.

| HTTP | code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` / `BAD_JSON` | missing/invalid fields, unknown status/merchant/courier |
| 404 | `NOT_FOUND` | order/courier/route not found |
| 409 | `INVALID_TRANSITION` | status change not allowed, courier not AVAILABLE |
| 500 | `INTERNAL` | unexpected |

## Demo data
Merchants `m1`, `m2` · Couriers `c1`, `c2` (AVAILABLE), `c3` (OFFLINE) · Orders `ord-1001`, `ord-1002` (CREATED).
