// Append-only money ledger. Amounts are whole minor units (piastres), never floats.
// Each entry is one record whose lines add up to zero, and its `id` is the idempotency key:
// the unique index on `id` makes posting the same event twice impossible.
// Mistakes are fixed with a reversing entry. Nothing here updates or deletes.
import { Router } from 'express';
import { wrap, badRequest, notFound, conflict } from './errors.js';
import { check } from './validate.js';
import { requireRole } from './auth.js';
import { config } from './config.js';

const toMinor = (n) => Math.round(n * 100);
const toMajor = (n) => n / 100;

async function post(store, entry) {
  const lines = entry.lines.filter((l) => l.amount !== 0);
  if (!lines.length) return null;
  if (lines.reduce((s, l) => s + l.amount, 0) !== 0 || !lines.every((l) => Number.isSafeInteger(l.amount))) throw new Error(`Unbalanced ledger entry ${entry.id}`);
  const doc = { orderId: null, courierId: null, merchantId: null, note: '', by: 'system', ...entry, lines, currency: config.currency, createdAt: new Date().toISOString() };
  try {
    return await store.insert('ledger', doc);
  } catch (e) {
    if (e.code === 11000) return null; // already posted
    throw e;
  }
}

// Money effect of a finished order. Safe to call again: a second call posts nothing.
export async function postOrder(store, o) {
  const base = { orderId: o.id, courierId: o.courierId, merchantId: o.merchantId };
  if (o.status === 'DELIVERED' && o.fees && o.courierId) {
    const amount = toMinor(o.amount);
    const delivery = toMinor(o.fees.deliveryFee);
    const commission = toMinor(o.fees.merchantCommission);
    const courierFee = toMinor(o.fees.courierPlatformFee);
    // Cash: the courier holds it until settlement. Card: the customer already paid the platform.
    const paidTo = o.paymentMethod === 'CARD' ? 'platform_cash' : 'courier_cash';
    return post(store, { id: `order:${o.id}:delivered`, type: 'DELIVERY', ...base, lines: [
      { account: paidTo, amount: amount + delivery }, // what the customer paid
      { account: 'merchant_payable', amount: commission - amount },
      { account: 'courier_payable', amount: courierFee - delivery },
      { account: 'platform_revenue', amount: -(commission + courierFee) },
    ] });
  }
  if (o.status === 'RETURNED' && o.returnFee > 0) {
    const fee = toMinor(o.returnFee);
    return post(store, { id: `order:${o.id}:returned`, type: 'RETURN_FEE', ...base, lines: [
      { account: 'merchant_payable', amount: fee }, { account: 'platform_revenue', amount: -fee },
    ] });
  }
  return null; // cancelled before pickup, or a free return: no money moved
}

const sum = (entries, account) => entries.flatMap((e) => e.lines).filter((l) => l.account === account).reduce((s, l) => s + l.amount, 0);

export const courierCash = async (store, courierId) => toMajor(sum(await store.list('ledger', { courierId }), 'courier_cash'));

export async function cashByCourier(store) {
  const minor = {};
  for (const e of await store.list('ledger')) if (e.courierId) minor[e.courierId] = (minor[e.courierId] || 0) + sum([e], 'courier_cash');
  return Object.fromEntries(Object.entries(minor).map(([k, v]) => [k, toMajor(v)]));
}

export async function merchantBalance(store, merchantId) {
  const entries = await store.list('ledger', { merchantId });
  return { due: toMajor(0 - sum(entries, 'merchant_payable')), entries: entries.length };
}

export async function settleCourier(store, courierId, receivedAmount, note, by) {
  const entries = await store.list('ledger', { courierId });
  const expected = sum(entries, 'courier_cash');
  if (expected <= 0) throw conflict('This courier holds no cash', null, 'NOTHING_TO_SETTLE');
  const received = toMinor(receivedAmount);
  const shortage = expected - received; // negative = surplus
  if (shortage && !note) throw badRequest('Some fields are invalid', { note: `explain the difference of ${toMajor(shortage)}` });
  // Numbered per courier: two people settling at the same moment produce the same id, and the second is refused.
  const n = entries.filter((e) => e.type === 'SETTLEMENT').length + 1;
  const entry = await post(store, { id: `settlement:${courierId}:${n}`, type: 'SETTLEMENT', courierId, note, by, lines: [
    { account: 'courier_cash', amount: -expected }, { account: 'platform_cash', amount: received }, { account: 'courier_receivable', amount: shortage },
  ] });
  if (!entry) throw conflict('This settlement was just recorded by someone else', null, 'ALREADY_SETTLED');
  return { ...entry, expected: toMajor(expected), received: toMajor(received), shortage: toMajor(shortage) };
}

export function ledgerRoutes(store) {
  const r = Router();
  r.use(requireRole('admin'));
  r.get('/', wrap(async (req, res) => {
    const { orderId, courierId, merchantId, type } = req.query;
    res.json(await store.list('ledger', { orderId, courierId, merchantId, type }, { sortBy: 'createdAt' }));
  }));
  r.get('/summary', wrap(async (_req, res) => {
    const entries = await store.list('ledger');
    const accounts = {};
    for (const l of entries.flatMap((e) => e.lines)) accounts[l.account] = (accounts[l.account] || 0) + l.amount;
    res.json({
      currency: config.currency, entries: entries.length, balanced: Object.values(accounts).reduce((s, n) => s + n, 0) === 0,
      accounts: Object.fromEntries(Object.entries(accounts).map(([k, v]) => [k, toMajor(v)])), cashByCourier: await cashByCourier(store),
    });
  }));
  // Posts anything a crash left out (order saved, entry not). Safe to run any time.
  r.post('/reconcile', wrap(async (_req, res) => {
    let posted = 0;
    for (const status of ['DELIVERED', 'RETURNED']) for (const o of await store.list('orders', { status })) if (await postOrder(store, o)) posted += 1;
    res.json({ posted });
  }));
  r.post('/:id/reverse', wrap(async (req, res) => {
    const { reason } = check(req.body, { reason: { type: 'string', required: true, max: 300 } });
    const e = await store.get('ledger', req.params.id);
    if (!e) throw notFound('Ledger entry');
    if (e.type === 'REVERSAL') throw conflict('A reversal cannot be reversed', null, 'NOT_REVERSIBLE');
    const done = await post(store, {
      id: `reversal:${e.id}`, type: 'REVERSAL', orderId: e.orderId, courierId: e.courierId, merchantId: e.merchantId, note: reason, by: req.auth.userId,
      reversalOf: e.id, lines: e.lines.map((l) => ({ ...l, amount: -l.amount })),
    });
    if (!done) throw conflict('This entry is already reversed', null, 'ALREADY_REVERSED');
    res.status(201).json(done);
  }));
  return r;
}
