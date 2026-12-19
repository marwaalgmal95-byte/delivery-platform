// MongoDB store (local MongoDB or MongoDB Atlas) using Mongoose.
import mongoose from 'mongoose';
import { Merchant, Courier, Order } from '../models/index.js';

const clean = (filter) => Object.fromEntries(Object.entries(filter).filter(([, v]) => v !== undefined));
const plain = (doc) => (doc ? doc.toObject() : null);

export function createMongoStore(uri) {
  return {
    kind: 'mongo',
    async connect() { await mongoose.connect(uri); },
    async listOrders(filter = {}) {
      return (await Order.find(clean(filter)).sort({ updatedAt: -1 })).map(plain);
    },
    async getOrder(id) { return plain(await Order.findOne({ id })); },
    async createOrder(order) { return plain(await Order.create(order)); },
    async updateOrder(id, patch) { return plain(await Order.findOneAndUpdate({ id }, patch, { returnDocument: 'after' })); },
    async listCouriers(filter = {}) { return (await Courier.find(clean(filter))).map(plain); },
    async getCourier(id) { return plain(await Courier.findOne({ id })); },
    async updateCourier(id, patch) { return plain(await Courier.findOneAndUpdate({ id }, patch, { returnDocument: 'after' })); },
    async listMerchants() { return (await Merchant.find()).map(plain); },
    async getMerchant(id) { return plain(await Merchant.findOne({ id })); },
  };
}
