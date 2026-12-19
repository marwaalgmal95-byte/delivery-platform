// Usage: npm run seed   (requires MONGODB_URI in .env). Wipes and reloads demo data.
import 'dotenv/config';
import mongoose from 'mongoose';
import { Merchant, Courier, Order } from './models/index.js';
import * as seed from './seed-data.js';

if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is not set. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI);
const t = new Date().toISOString();
await Promise.all([Merchant.deleteMany({}), Courier.deleteMany({}), Order.deleteMany({})]);
await Merchant.insertMany(seed.merchants);
await Courier.insertMany(seed.couriers.map((c) => ({ ...c, updatedAt: t })));
await Order.insertMany(seed.orders.map((o) => ({
  ...o, status: 'CREATED', courierId: null,
  history: [{ status: 'CREATED', at: t, note: 'Seeded' }], createdAt: t, updatedAt: t,
})));
console.log(`Seeded ${seed.merchants.length} merchants, ${seed.couriers.length} couriers, ${seed.orders.length} orders.`);
await mongoose.disconnect();
