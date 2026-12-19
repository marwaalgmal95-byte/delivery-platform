import 'dotenv/config';
import { createApp } from './app.js';
import { createMemoryStore } from './store/memory.js';
import { createMongoStore } from './store/mongo.js';

const PORT = Number(process.env.PORT) || 4000;
const uri = process.env.MONGODB_URI;

const store = uri ? createMongoStore(uri) : createMemoryStore();
await store.connect();

createApp(store).listen(PORT, () => {
  console.log(`API running on http://localhost:${PORT} (store: ${store.kind})`);
  if (!uri) console.log('MONGODB_URI not set -> using in-memory demo data (resets on restart).');
});
