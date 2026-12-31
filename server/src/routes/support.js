// Messages between a merchant and operations: a complaint, an order request or a question, answered as a conversation.
import { Router } from 'express';
import { wrap, badRequest, notFound } from '../errors.js';
import { check } from '../validate.js';
import { requireRole, newId } from '../auth.js';
import { SUPPORT_TYPES, SUPPORT_STATUS } from '../constants.js';

const now = () => new Date().toISOString();

export function supportRoutes(store) {
  const r = Router();
  r.use(requireRole('merchant', 'admin'));
  const isOps = (req) => req.auth.role === 'admin';

  async function load(req) {
    const t = await store.get('support_threads', req.params.id);
    if (!t || (!isOps(req) && t.merchantId !== req.auth.merchantId)) throw notFound('Conversation');
    return t;
  }
  async function withMessages(req, threads) {
    if (!threads.length) return [];
    const [messages, merchants] = await Promise.all([
      store.list('support_messages', isOps(req) ? {} : { merchantId: req.auth.merchantId }, { sortBy: 'createdAt', desc: false }),
      isOps(req) ? store.list('merchants') : [],
    ]);
    const names = new Map(merchants.map((m) => [m.id, m.name]));
    return threads.map(({ unreadByOps, unreadByMerchant, ...t }) => ({
      ...t, ...(isOps(req) ? { merchantName: names.get(t.merchantId) || t.merchantId } : {}),
      unread: isOps(req) ? unreadByOps : unreadByMerchant,
      messages: messages.filter((m) => m.threadId === t.id).map(({ id, from, text, createdAt }) => ({ id, from, text, createdAt })),
    }));
  }
  const say = (thread, req, text, at) => store.insert('support_messages', {
    id: newId('msg'), threadId: thread.id, merchantId: thread.merchantId, from: isOps(req) ? 'operations' : 'merchant', userId: req.auth.userId, text, createdAt: at,
  });

  // Newest first. ?status=OPEN|ANSWERED|CLOSED &type=
  r.get('/', wrap(async (req, res) => {
    const { status, type } = req.query;
    if (status && !SUPPORT_STATUS.includes(status)) throw badRequest(`Unknown status: ${status}`);
    if (type && !SUPPORT_TYPES.includes(type)) throw badRequest(`Unknown type: ${type}`);
    const threads = await store.list('support_threads', { status, type, ...(isOps(req) ? {} : { merchantId: req.auth.merchantId }) });
    res.json(await withMessages(req, threads));
  }));

  r.post('/', requireRole('merchant'), wrap(async (req, res) => {
    const b = check(req.body, {
      type: { type: 'enum', required: true, values: SUPPORT_TYPES }, message: { type: 'string', required: true, max: 1000 }, orderId: { type: 'string', max: 40 },
    });
    if (b.orderId && (await store.get('orders', b.orderId))?.merchantId !== req.auth.merchantId) throw badRequest('Some fields are invalid', { orderId: 'unknown order' });
    const t = now();
    const thread = { id: newId('sup'), merchantId: req.auth.merchantId, type: b.type, orderId: b.orderId || null, status: 'OPEN', unreadByOps: true, unreadByMerchant: false, createdAt: t, updatedAt: t };
    await store.insert('support_threads', thread);
    await say(thread, req, b.message, t);
    res.status(201).json((await withMessages(req, [thread]))[0]);
  }));

  // Either side replies. A merchant's reply reopens a closed conversation.
  r.post('/:id/messages', wrap(async (req, res) => {
    const { message } = check(req.body, { message: { type: 'string', required: true, max: 1000 } });
    const thread = await load(req);
    const t = now();
    await say(thread, req, message, t);
    const updated = await store.update('support_threads', thread.id, isOps(req)
      ? { status: 'ANSWERED', unreadByMerchant: true, unreadByOps: false, updatedAt: t }
      : { status: 'OPEN', unreadByOps: true, unreadByMerchant: false, updatedAt: t });
    res.status(201).json((await withMessages(req, [updated]))[0]);
  }));

  r.post('/:id/read', wrap(async (req, res) => {
    const thread = await load(req);
    await store.update('support_threads', thread.id, isOps(req) ? { unreadByOps: false } : { unreadByMerchant: false });
    res.json({ ok: true });
  }));

  r.patch('/:id', requireRole('admin'), wrap(async (req, res) => {
    const { status } = check(req.body, { status: { type: 'enum', required: true, values: ['OPEN', 'CLOSED'] } });
    const thread = await load(req);
    res.json((await withMessages(req, [await store.update('support_threads', thread.id, { status, unreadByOps: false, updatedAt: now() })]))[0]);
  }));
  return r;
}
