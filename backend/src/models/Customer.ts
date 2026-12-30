import { Schema, model } from 'mongoose';

const customerSchema = new Schema({
  ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  phone: { type: String, required: true, trim: true, maxlength: 30 },
  email: { type: String, trim: true, lowercase: true, maxlength: 254 },
  address: { type: String, trim: true, maxlength: 500 },
  notes: { type: String, trim: true, maxlength: 2000 },
  archivedAt: { type: Date, default: null },
}, { timestamps: true });

customerSchema.index({ ownerId: 1, name: 1 });
customerSchema.index({ ownerId: 1, phone: 1 });

export const Customer = model('Customer', customerSchema);
