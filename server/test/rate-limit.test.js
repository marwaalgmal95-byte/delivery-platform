// Runs in its own process, so the flag does not leak into the other tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.TEST_RATE_LIMIT = 'true';
const { setup } = await import('./helpers.js');

test('sign-in limit: right passwords never count, wrong ones lock only that account', async () => {
  const { anon } = await setup();
  const login = (user, password) => anon.post('/api/auth/login').send({ email: `${user}@demo.local`, password });
  for (let i = 0; i < 40; i++) await login('merchant1', 'Demo@1234').expect(200);
  for (let i = 0; i < 30; i++) await login('courier1', 'wrong-password').expect(401);
  const r = await login('courier1', 'wrong-password').expect(429);
  assert.equal(r.body.error.code, 'TOO_MANY_ATTEMPTS');
  await login('courier2', 'Demo@1234').expect(200);
});
