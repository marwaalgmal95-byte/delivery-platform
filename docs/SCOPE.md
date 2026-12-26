# Scope: Core first, then Phase 2

Phase 2 starts only when every Core box is ticked and all tests pass.

## Core (final presentation, 31 December)
- [x] API: sign-in, tenants, plans, order cycle, returns, complaints, vehicles, ratings
- [x] API: race-safe accept, nearest-courier dispatch, money ledger, settlements, cash limit, secret tracking links
- [x] API: 60 s answer limit on automatic offers, delivery fee by distance
- [x] «مسار» design system in the shared client files (docs/Design_System.md)
- [ ] Merchant pages (Hussein)
- [ ] Courier pages (Selma)
- [ ] Customer pages (Moamen)
- [ ] Operations pages (Nada)
- [ ] Full cycle run twice on Render

## Phase 2 (one at a time, tests stay green)
- [ ] Photo proof of delivery: needs private file storage, plus compression in the browser before upload
- [ ] Merchant payouts and courier wallet
- [ ] Merchant API keys, several branches per merchant, scheduled orders
- [ ] Heat maps and advanced reports

## Mapping from the Masar review
The review was written for Laravel/MySQL and more statuses. This project is Node/MongoDB and keeps its 7 statuses, because four screens already depend on them.

| Review | Here |
|---|---|
| `lockForUpdate()` in a transaction | atomic compare-and-set in the store (`updateWhere`) |
| `dispatching`, `escalated` | `CREATED` + `order.dispatch` (`attempts`, `rejectedBy`, `escalatedAt`) |
| `assigned` + `accepted` | `ASSIGNED` |
| `picked_up` + `on_the_way` | `IN_DELIVERY` |
| `failed_delivery` + `return_to_merchant` | `RETURNED` |
| `financial_transactions` + `idempotency_key` | `ledger`, where `id` is the unique key |
| 3 active orders per courier | 1 (a courier is BUSY until the order ends) |
| `Asia/Riyadh` | `Africa/Cairo`, to match the currency EGP (`TIMEZONE`, `CURRENCY`) |
