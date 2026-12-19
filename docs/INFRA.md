# Infrastructure (no secrets in this file)

| Service | What | Name / ID |
|---|---|---|
| MongoDB Atlas | Project | `delivery-platform` (6b259b28c8f11d9e9d249fd2) |
| MongoDB Atlas | Free cluster (AWS Frankfurt, EU_CENTRAL_1) | `delivery-cluster` → `mongodb+srv://delivery-cluster.rylsma5.mongodb.net` |
| MongoDB Atlas | Database | `delivery` (collections: merchants, couriers, orders) |
| Postman | Team workspace | `Delivery Platform` — collection `Delivery Platform API`, environment `Delivery - Local` |
| Railway | Project | `delivery-platform` (env: production) |
| Render | Workspace | `Marwa's workspace` — blueprint in `render.yaml` |

Connection string format for `server/.env` (get the real user/password from the Team Leader, never commit it):
```
MONGODB_URI=mongodb+srv://<user>:<password>@delivery-cluster.rylsma5.mongodb.net/delivery?retryWrites=true&w=majority
```
