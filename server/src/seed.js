// Usage: npm run seed  — adds demo data to the database in MONGODB_URI (never deletes).
import 'dotenv/config';
import { createMongoStore } from './store/mongo.js';
import { seedDemo, DEMO_PASSWORD } from './demo.js';

if (!process.env.MONGODB_URI) { console.error('MONGODB_URI is not set.'); process.exit(1); }
const store = createMongoStore(process.env.MONGODB_URI);
await store.connect();
await seedDemo(store);
console.log(`Demo data ready. Demo accounts use the password ${DEMO_PASSWORD} (see README).`);
await store.close();
