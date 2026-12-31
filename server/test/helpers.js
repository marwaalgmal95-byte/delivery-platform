import request from 'supertest';
import { createApp } from '../src/app.js';
import { createMemoryStore } from '../src/store/memory.js';
import { seedDemo, DEMO_PASSWORD } from '../src/demo.js';

export async function setup() {
  const store = createMemoryStore();
  await seedDemo(store);
  const app = createApp(store);
  const tokens = {};
  for (const [k, email] of Object.entries({
    admin: 'admin@demo.local', m1: 'merchant1@demo.local', m2: 'merchant2@demo.local', c1: 'courier1@demo.local', c2: 'courier2@demo.local',
  })) {
    const r = await request(app).post('/api/auth/login').send({ email, password: DEMO_PASSWORD });
    tokens[k] = r.body.token;
  }
  const as = (who) => ({
    get: (u) => request(app).get(u).set('Authorization', `Bearer ${tokens[who]}`),
    post: (u) => request(app).post(u).set('Authorization', `Bearer ${tokens[who]}`),
    del: (u) => request(app).delete(u).set('Authorization', `Bearer ${tokens[who]}`),
    patch: (u) => request(app).patch(u).set('Authorization', `Bearer ${tokens[who]}`),
  });
  return { app, store, as, anon: request(app) };
}

export const newOrder = (extra = {}) => ({
  customerName: 'Test Customer', customerPhone: '01200000099', customerPhoneAlt: '01200000098', address: 'القاهرة', amount: 100, ...extra,
});
