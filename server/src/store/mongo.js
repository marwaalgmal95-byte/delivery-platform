// MongoDB store (local or Atlas). Documents keep our own string `id`; Mongo's _id is hidden.
import mongoose from 'mongoose';

const clean = (filter) => Object.fromEntries(Object.entries(filter).filter(([, v]) => v !== undefined));
const NO_ID = { projection: { _id: 0 } };
const COLLECTIONS = ['users', 'merchants', 'couriers', 'orders', 'courier_applications', 'vehicle_requests', 'complaints', 'ratings', 'ledger', 'products', 'support_threads', 'support_messages'];

export function createMongoStore(uri) {
  let db;
  const c = (name) => db.collection(name);
  return {
    kind: 'mongo',
    async connect() {
      await mongoose.connect(uri);
      db = mongoose.connection.db;
      await Promise.all(COLLECTIONS.map((name) => c(name).createIndex({ id: 1 }, { unique: true })));
      await c('users').createIndex({ email: 1 }, { unique: true, sparse: true });
      await c('orders').createIndex({ merchantId: 1, status: 1, updatedAt: -1 });
      await c('orders').createIndex({ trackingToken: 1 }, { unique: true, sparse: true });
      await c('orders').createIndex({ governorate: 1, status: 1 });
      await c('products').createIndex({ merchantId: 1, active: 1 });
      await c('support_threads').createIndex({ merchantId: 1, updatedAt: -1 });
      await c('support_messages').createIndex({ merchantId: 1, createdAt: 1 });
      await c('ledger').createIndex({ courierId: 1, createdAt: -1 });
      await c('ledger').createIndex({ merchantId: 1, createdAt: -1 });
    },
    async close() { await mongoose.disconnect(); },
    async list(name, filter = {}, { sortBy = 'updatedAt', desc = true } = {}) {
      return c(name).find(clean(filter), NO_ID).sort({ [sortBy]: desc ? -1 : 1 }).toArray();
    },
    async count(name, filter = {}) { return c(name).countDocuments(clean(filter)); },
    async get(name, id) { return c(name).findOne({ id }, NO_ID); },
    async findOne(name, filter) { return c(name).findOne(clean(filter), NO_ID); },
    async insert(name, doc) { await c(name).insertOne({ ...doc }); return doc; },
    // Atomic compare-and-set: applies the patch only if the record still matches `expected`, else returns null.
    async updateWhere(name, id, expected, patch) {
      return c(name).findOneAndUpdate({ ...clean(expected), id }, { $set: patch }, { returnDocument: 'after', ...NO_ID });
    },
    async update(name, id, patch) {
      return c(name).findOneAndUpdate({ id }, { $set: patch }, { returnDocument: 'after', ...NO_ID });
    },
  };
}
