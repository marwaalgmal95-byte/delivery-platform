// MongoDB store (local or Atlas). Documents keep our own string `id`; Mongo's _id is hidden.
import mongoose from 'mongoose';

const clean = (filter) => Object.fromEntries(Object.entries(filter).filter(([, v]) => v !== undefined));
const NO_ID = { projection: { _id: 0 } };
const COLLECTIONS = ['users', 'merchants', 'couriers', 'orders', 'courier_applications', 'vehicle_requests', 'complaints', 'ratings'];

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
    },
    async close() { await mongoose.disconnect(); },
    async list(name, filter = {}, { sortBy = 'updatedAt', desc = true } = {}) {
      return c(name).find(clean(filter), NO_ID).sort({ [sortBy]: desc ? -1 : 1 }).toArray();
    },
    async count(name, filter = {}) { return c(name).countDocuments(clean(filter)); },
    async get(name, id) { return c(name).findOne({ id }, NO_ID); },
    async findOne(name, filter) { return c(name).findOne(clean(filter), NO_ID); },
    async insert(name, doc) { await c(name).insertOne({ ...doc }); return doc; },
    async update(name, id, patch) {
      return c(name).findOneAndUpdate({ id }, { $set: patch }, { returnDocument: 'after', ...NO_ID });
    },
  };
}
