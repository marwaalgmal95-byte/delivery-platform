# Delivery Platform — منصة التوصيل

Merchant → Courier → Customer → Operations, sharing one order lifecycle:
`CREATED → ASSIGNED → IN_DELIVERY → DELIVERED` (+ `CANCELLED`, `DELAYED`).

**Stack:** React (Vite) · Node.js / Express · MongoDB (Mongoose) — or in-memory demo data when no DB is set · Leaflet + OpenStreetMap for maps.

## Live demo
- Web: https://delivery-web-0l0d.onrender.com  (`/merchant`, `/courier`, `/track/ord-1001`, `/ops`)
- API: https://delivery-api-bwsz.onrender.com/api/health
- Free Render plan: the API sleeps after ~15 min idle; the first request can take ~50 s.

## Quick start (VS Code)
Requires Node.js 20+.
```bash
git clone <repo-url> && cd delivery-platform
git checkout develop
npm run install:all
cp server/.env.example server/.env     # leave MONGODB_URI empty to use demo data
npm run dev:api                        # terminal 1 → http://localhost:4000/api/health
npm run dev:web                        # terminal 2 → http://localhost:5173
```
With MongoDB (local or Atlas): set `MONGODB_URI` in `server/.env`, then `npm run seed` once.

Run API tests: `npm test`

## Pages
| Route | Part | Owner | Branch |
|---|---|---|---|
| `/merchant` | Merchant Dashboard — create & follow orders | Member 1 | `feature/merchant-dashboard` |
| `/courier` | Courier App — accept order, change status until delivery | Member 2 | `feature/courier-app` |
| `/track/:orderId` | Customer Tracking | Member 3 | `feature/customer-tracking` |
| `/ops` | Operations Dashboard — map, orders, couriers | Member 4 | `feature/operations-dashboard` |
| `server/` | Core API, integration, review, final testing | Team Leader | `feature/api-*` |

## Project layout
```
server/   Express API  (src/app.js routes · src/constants.js statuses · src/store memory|mongo · test/)
client/   React app    (src/shared/api.js ← use this · src/pages/<part>/ ← your folder)
docs/     API.md (contract) · ISSUES.md (tasks per member)
postman/  Collection + environment — import into Postman
```

## Team rules
1. Work from VS Code on **your own branch**. Never commit directly to `main`.
2. Each phase ends with a **Pull Request into `develop`**, reviewed by another member before merge.
3. Only touch your own folder under `client/src/pages/`. Shared files (`shared/`, `server/`, `docs/API.md`) change through the Team Leader.
4. Use the statuses and field names in [`docs/API.md`](docs/API.md) exactly.
5. No secrets in GitHub — only `.env.example` is committed.
6. No optional features until the full order cycle works.

```bash
git checkout develop && git pull
git checkout -b feature/<your-part>
# ...work...
git add . && git commit -m "feat(<part>): <what>"
git push -u origin feature/<your-part>   # then open a PR → develop
```

## The cycle that must work at the end
Merchant creates order → courier sees & accepts it → customer opens link and tracks it → operations monitors it → courier changes status → customer sees update → courier confirms delivery → every screen shows `DELIVERED`.

## Daily stand-up (10–15 min)
What did I finish? What will I do today? What is blocking me? — logged by the Team Leader in the "Daily stand-up" issue.
