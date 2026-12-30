import { Schema, model } from 'mongoose';

export const billingFrequencies = ['monthly', 'quarterly', 'semiannual', 'annual'] as const;
export type BillingFrequency = typeof billingFrequencies[number];

const policySchema = new Schema({
  ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
  provider: { type: String, required: true, trim: true, maxlength: 120 },
  type: { type: String, required: true, trim: true, maxlength: 120 },
  policyNumber: { type: String, required: true, trim: true, maxlength: 100 },
  premiumAmount: { type: Number, required: true, min: 0.01 },
  currency: { type: String, required: true, uppercase: true, default: 'INR', minlength: 3, maxlength: 3 },
  billingFrequency: { type: String, enum: billingFrequencies, required: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, default: null },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

policySchema.index({ ownerId: 1, policyNumber: 1 }, { unique: true });
export const Policy = model('Policy', policySchema);
