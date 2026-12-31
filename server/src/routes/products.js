// The merchant's store: products with a price and an optional stock count.
import { Router } from 'express';
import { wrap, badRequest, conflict, notFound } from '../errors.js';
import { check } from '../validate.js';
import { requireRole, newId } from '../auth.js';

const now = () => new Date().toISOString();
const round2 = (n) => Math.round(n * 100) / 100;
const MAX_PRODUCTS = 500;
const RULES = {
  name: { type: 'string', max: 60 }, price: { type: 'number', min: 0, max: 1000000 },
  stock: { type: 'int', min: 0, max: 100000 }, category: { type: 'string', max: 40 },
};

export function productRoutes(store) {
  const r = Router();
  const mine = async (req) => {
    const p = await store.get('products', req.params.id);
    if (!p || !p.active || p.merchantId !== req.auth.merchantId) throw notFound('Product');
    return p;
  };

  r.get('/', requireRole('merchant', 'admin'), wrap(async (req, res) => {
    const merchantId = req.auth.role === 'merchant' ? req.auth.merchantId : req.query.merchantId;
    if (!merchantId || typeof merchantId !== 'string') throw badRequest('merchantId is required');
    res.json(await store.list('products', { merchantId, active: true }, { sortBy: 'name', desc: false }));
  }));

  // No stock, or stock: null → the product is not counted and is always available.
  r.post('/', requireRole('merchant'), wrap(async (req, res) => {
    const b = check(req.body, { ...RULES, name: { ...RULES.name, required: true }, price: { ...RULES.price, required: true } });
    if ((await store.count('products', { merchantId: req.auth.merchantId, active: true })) >= MAX_PRODUCTS) throw conflict(`A store holds up to ${MAX_PRODUCTS} products`, null, 'STORE_FULL');
    const t = now();
    const doc = { id: newId('prd'), merchantId: req.auth.merchantId, name: b.name, price: round2(b.price), stock: b.stock ?? null, category: b.category || '', active: true, createdAt: t, updatedAt: t };
    await store.insert('products', doc);
    res.status(201).json(doc);
  }));

  r.patch('/:id', requireRole('merchant'), wrap(async (req, res) => {
    const p = await mine(req);
    const b = check(req.body, RULES);
    if (b.price !== undefined) b.price = round2(b.price);
    if (req.body?.stock === null) b.stock = null;
    if (req.body?.category === '') b.category = '';
    res.json(await store.update('products', p.id, { ...b, updatedAt: now() }));
  }));

  // Hidden, not erased: old orders still point at it.
  r.delete('/:id', requireRole('merchant'), wrap(async (req, res) => {
    const p = await mine(req);
    await store.update('products', p.id, { active: false, updatedAt: now() });
    res.json({ ok: true });
  }));
  return r;
}

// [{ productId, qty }] → lines with the name and price of this moment. Prices always come from the store, never the browser.
export async function readItems(store, merchantId, items) {
  const bad = (message) => badRequest('Some fields are invalid', { items: message });
  if (!Array.isArray(items) || !items.length || items.length > 50) throw bad('must be a list of 1 to 50 products');
  const lines = [];
  for (const it of items) {
    if (!it || typeof it.productId !== 'string' || !Number.isInteger(it.qty) || it.qty < 1 || it.qty > 1000) throw bad('each line needs productId and a whole qty from 1 to 1000');
    if (lines.some((l) => l.productId === it.productId)) throw bad('each product may appear once');
    const p = await store.get('products', it.productId);
    if (!p || !p.active || p.merchantId !== merchantId) throw bad(`unknown product ${it.productId}`);
    lines.push({ productId: p.id, name: p.name, price: p.price, qty: it.qty });
  }
  return { lines, amount: round2(lines.reduce((s, l) => s + l.price * l.qty, 0)) };
}

// Compare-and-set, so two orders at the same moment never sell the same last piece.
async function move(store, line, by) {
  for (let i = 0; i < 20; i += 1) {
    const p = await store.get('products', line.productId);
    if (!p || p.stock === null) return true;
    if (p.stock + by < 0) return false;
    if (await store.updateWhere('products', p.id, { stock: p.stock }, { stock: p.stock + by, updatedAt: now() })) return true;
  }
  return false;
}

export async function takeStock(store, lines) {
  const taken = [];
  for (const line of lines) {
    if (await move(store, line, -line.qty)) { taken.push(line); continue; }
    await returnStock(store, taken);
    const left = (await store.get('products', line.productId))?.stock ?? 0;
    throw conflict(`Not enough stock: ${line.name}`, { productId: line.productId, name: line.name, left }, 'OUT_OF_STOCK');
  }
}
export async function returnStock(store, lines = []) {
  for (const line of lines || []) await move(store, line, line.qty);
}
