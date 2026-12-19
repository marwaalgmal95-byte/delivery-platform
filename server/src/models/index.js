import mongoose from 'mongoose';

const point = new mongoose.Schema({ lat: Number, lng: Number }, { _id: false });

const toJSON = {
  versionKey: false,
  transform: (_doc, ret) => { delete ret._id; return ret; },
};

const merchantSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  phone: String,
  address: String,
  location: point,
}, { toJSON, toObject: toJSON });

const courierSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  phone: String,
  status: { type: String, enum: ['AVAILABLE', 'BUSY', 'OFFLINE'], default: 'AVAILABLE' },
  location: point,
  updatedAt: String,
}, { toJSON, toObject: toJSON });

const historySchema = new mongoose.Schema({ status: String, at: String, note: String }, { _id: false });

const orderSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  merchantId: { type: String, required: true, index: true },
  customerName: { type: String, required: true },
  customerPhone: { type: String, required: true },
  address: { type: String, required: true },
  location: point,
  amount: { type: Number, required: true, min: 0 },
  notes: String,
  status: {
    type: String,
    enum: ['CREATED', 'ASSIGNED', 'IN_DELIVERY', 'DELIVERED', 'CANCELLED', 'DELAYED'],
    default: 'CREATED',
    index: true,
  },
  courierId: { type: String, default: null, index: true },
  history: [historySchema],
  createdAt: String,
  updatedAt: String,
}, { toJSON, toObject: toJSON });

export const Merchant = mongoose.models.Merchant || mongoose.model('Merchant', merchantSchema);
export const Courier = mongoose.models.Courier || mongoose.model('Courier', courierSchema);
export const Order = mongoose.models.Order || mongoose.model('Order', orderSchema);
