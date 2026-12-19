# Tasks per member (mirrors GitHub Issues)

Create them on GitHub with: `node scripts/create-issues.mjs <owner/repo>`

## [Team Leader] Project setup: repo, develop branch, API v1, statuses
_Labels: team-leader, setup_

- [x] Stack: React + Node/Express + MongoDB (in-memory fallback)
- [x] Repository + `develop` branch
- [ ] Add the 4 members as collaborators
- [x] .gitignore, .env.example, README.md
- [x] Initial API + order statuses (docs/API.md)
- [x] Order / Courier / Merchant shapes
- [x] Issues for every member
- [ ] Branch protection on main/develop (PR + 1 review)

## [Team Leader] Test & freeze API contract (POST/GET orders, assign, status)
_Labels: team-leader, api_

- [ ] Test POST /api/orders and GET /api/orders (Postman collection)
- [ ] Test PATCH /api/orders/:id/assign and /status
- [ ] Freeze field names; help members wire the API
- [ ] Resolve any naming mismatch

## [Team Leader] Integration: merge the 4 PRs into develop and run the full cycle
_Labels: team-leader, integration_

- [ ] Review & merge PRs into develop
- [ ] Run the full order cycle end to end
- [ ] Fix conflicts and integration bugs

## [Team Leader] Map approach (Leaflet + OSM), demo data, secrets check
_Labels: team-leader, map_

- [ ] Confirm Leaflet + OpenStreetMap
- [ ] Demo merchants / couriers / orders
- [ ] Make sure no secret keys are in GitHub

## [Team Leader] Testing, README run steps, bug list, final release on main
_Labels: team-leader, release_

- [ ] Run the order cycle 5 times
- [ ] Review PRs and main
- [ ] README run steps
- [ ] Bug list ordered by priority
- [ ] Merge final version to main, tag v1.0.0
- [ ] Record 3–5 min demo, assign presentation roles

## [Member 1] Merchant Dashboard: create-order form + orders list
_Labels: merchant_

Branch: `feature/merchant-dashboard` · Folder: `client/src/pages/merchant/`
- [ ] Merchant dashboard page
- [ ] Create-order form (customerName, customerPhone, address, amount, location)
- [ ] Wire to `api.createOrder()` + success / error message
- [ ] Orders list from `api.listOrders({ merchantId })`
- [ ] Show order status + Refresh / simple auto-refresh
- [ ] Status updates after courier accepts

## [Member 2] Courier App: available orders, accept, change status until DELIVERED
_Labels: courier_

Branch: `feature/courier-app` · Folder: `client/src/pages/courier/`
- [ ] Available orders page (`status=CREATED`) with order cards
- [ ] Accept button → `api.assignOrder(id, courierId)`
- [ ] IN_DELIVERY and DELIVERED buttons → `api.updateStatus()`
- [ ] Block invalid transitions in the UI (API returns 409)
- [ ] Show orders assigned to this courier; courier AVAILABLE/BUSY
- [ ] (Day 5) Demo courier location + simulate location update

## [Member 3] Customer Tracking: /track/:orderId page with timeline
_Labels: customer_

Branch: `feature/customer-tracking` · Folder: `client/src/pages/customer/`
- [ ] Tracking page at `/track/:orderId`
- [ ] Status card: customer name, address, amount
- [ ] Simple timeline from `order.history`
- [ ] Refresh manually or every 30s
- [ ] Friendly message when order not found (404)
- [ ] (Day 5) Map with customer + courier, delay message

## [Member 4] Operations Dashboard: orders, filters, stats, map
_Labels: operations_

Branch: `feature/operations-dashboard` · Folder: `client/src/pages/operations/`
- [ ] Orders table / cards with status colors
- [ ] Assigned courier column
- [ ] Filter by status + counts per status (`api.stats()`)
- [ ] Sort by last update
- [ ] (Day 5) Leaflet map with markers for orders and couriers, colored by status

## Daily stand-up log
_Labels: meeting_

Each day, one comment per member:
1. What did I finish?
2. What will I do today?
3. What is blocking me?

