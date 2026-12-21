import 'dotenv/config';
import { config, isProd } from './config.js';
import { createApp } from './app.js';
import { createMemoryStore } from './store/memory.js';
import { createMongoStore } from './store/mongo.js';
import { seedDemo } from './demo.js';

if (isProd && config.jwtSecret === 'dev-only-secret-change-me') {
  console.error('JWT_SECRET must be set in production.');
  process.exit(1);
}

const store = config.mongoUri ? createMongoStore(config.mongoUri) : createMemoryStore();
await store.connect();
if (config.seedDemo) await seedDemo(store);

createApp(store).listen(config.port, () => {
  console.log(`API v2 on http://localhost:${config.port} (store: ${store.kind}, demo data: ${config.seedDemo})`);
});
