import { Schema, model } from 'mongoose';

const paymentSchema = new Schema({
  ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
  policyId: { type: Schema.Types.ObjectId, ref: 'Policy', required: true, index: true },
  dueDate: { type: Date, required: true },
  amount: { type: Number, required: true, min: 0.01 },
  paidAt: { type: Date, required: true },
  method: { type: String, trim: true, maxlength: 60 },
  reference: { type: String, trim: true, maxlength: 120 },
  notes: { type: String, trim: true, maxlength: 1000 },
}, { timestamps: true });

// Reject an accidental replay of the same amount for the same installment, including concurrent retries.
paymentSchema.index({ policyId: 1, dueDate: 1, amount: 1 }, { unique: true });
paymentSchema.index({ policyId: 1, dueDate: 1, paidAt: -1 });
export const Payment = model('Payment', paymentSchema);
