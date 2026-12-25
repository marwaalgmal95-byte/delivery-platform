# Infrastructure (no secrets in this file)

| Service | What | Name / ID |
|---|---|---|
| MongoDB Atlas | Project | `delivery-platform` (6b259b28c8f11d9e9d249fd2) |
| MongoDB Atlas | Free cluster (AWS Frankfurt, EU_CENTRAL_1) | `delivery-cluster` → `mongodb+srv://delivery-cluster.rylsma5.mongodb.net` |
| MongoDB Atlas | Database | `delivery` (collections and indexes are created by the server on start, including the append-only `ledger`) |
| Postman | Team workspace | `Delivery Platform` — collection `Delivery Platform API`, environment `Delivery - Local` |
| Railway | Project | `delivery-platform` — service `delivery-api` configured, waiting for Railway GitHub access |
| Render | API web service (Frankfurt, free) | `delivery-api` → https://delivery-api-bwsz.onrender.com |
| Render | Static site | `delivery-web` → https://delivery-web-0l0d.onrender.com |
| Postman | Environment | `Delivery - Production (Render)` |

Connection string format for `server/.env` (get the real user/password from the Team Leader, never commit it):
```
MONGODB_URI=mongodb+srv://<user>:<password>@delivery-cluster.rylsma5.mongodb.net/delivery?retryWrites=true&w=majority
```

Note: Render is not linked to GitHub, so pushes to `main` do not auto-deploy. Trigger a manual deploy from the Render dashboard (or connect GitHub under Render → Account Settings → Git Deployment Credentials).

After each deploy (API first, then web), run **Actions → Live check** on GitHub. It runs the full Postman collection against Render.
