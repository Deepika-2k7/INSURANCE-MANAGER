import { RequestHandler } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { AuthedRequest } from '../middleware/auth';
import { Payment } from '../models/Payment';
import { Policy } from '../models/Policy';
import { AppError } from '../utils/AppError';
import { sameDay, scheduledDueDates } from '../utils/billing';
import { notifyPaymentConfirmationSafely } from '../services/notificationDelivery.service';

const idSchema = z.string().refine(Types.ObjectId.isValid, 'Invalid id');
const isoDateInput = z.union([
  z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((value) => {
      const date = new Date(`${value}T00:00:00.000Z`);
      return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
    }),
  z.string().datetime({ offset: true }),
]).transform((value) => new Date(value));
export const paymentInput = z.object({
  dueDate: isoDateInput.optional(),
  amount: z.number().finite().positive(),
  paidAt: isoDateInput.optional(),
  method: z.string().trim().max(60).optional(),
  reference: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(1000).optional(),
});
const ownerId = (req: Parameters<RequestHandler>[0]) => (req as AuthedRequest).userId as string;

export function isDuplicatePayment(
  payments: Array<{ dueDate: Date; amount: number }>,
  dueDate: Date,
  amount: number
): boolean {
  return payments.some((payment) => sameDay(payment.dueDate, dueDate) && payment.amount === amount);
}

async function findPolicy(policyId: string) {
  return Policy.findById(policyId);
}

export const listPayments: RequestHandler = async (req, res) => {
  const policyId = idSchema.parse(req.params.id);
  const policy = await findPolicy(policyId);
  if (!policy) throw new AppError(404, 'Policy not found');
  const payments = await Payment.find({ policyId }).sort({ paidAt: -1, createdAt: -1 });
  res.json({ payments });
};

export const createPayment: RequestHandler = async (req, res) => {
  const policyId = idSchema.parse(req.params.id);
  const data = paymentInput.parse(req.body);
  if (data.paidAt && data.paidAt > new Date()) {
    throw new AppError(400, 'paidAt cannot be in the future');
  }
  const policy = await Policy.findOne({ _id: policyId, isActive: true });
  if (!policy) throw new AppError(404, 'Active policy not found');

  // Calculate installment balance across every payment attached to this policy.
  const existingPayments = await Payment.find({ policyId });
  const today = new Date();
  const horizon = existingPayments.reduce((latest, payment) => Math.max(latest, payment.dueDate.getTime()), today.getTime());
  const scheduleThrough = new Date(horizon + 370 * 24 * 60 * 60 * 1000);
  const dates = scheduledDueDates(policy.startDate, policy.billingFrequency, scheduleThrough, policy.endDate);
  const dueDate = data.dueDate ?? dates.find((date) => {
    const paid = existingPayments.filter((item) => sameDay(item.dueDate, date)).reduce((sum, item) => sum + item.amount, 0);
    return paid < policy.premiumAmount;
  });
  if (!dueDate || !dates.some((date) => sameDay(date, dueDate))) {
    throw new AppError(400, 'dueDate must match an installment in this policy schedule');
  }
  const normalizedDueDate = new Date(Date.UTC(dueDate.getUTCFullYear(), dueDate.getUTCMonth(), dueDate.getUTCDate()));
  if (isDuplicatePayment(existingPayments, normalizedDueDate, data.amount)) {
    throw new AppError(409, 'Duplicate payment for this installment');
  }
  const paidAmount = existingPayments.filter((item) => sameDay(item.dueDate, normalizedDueDate)).reduce((sum, item) => sum + item.amount, 0);
  const remaining = Math.max(0, policy.premiumAmount - paidAmount);
  if (data.amount > remaining) throw new AppError(400, `Payment exceeds the remaining installment amount (${remaining})`);

  const payment = await Payment.create({
    ...data,
    dueDate: normalizedDueDate,
    paidAt: data.paidAt ?? new Date(),
    ownerId: ownerId(req),
    customerId: policy.customerId,
    policyId,
  });
  void notifyPaymentConfirmationSafely({
    id: payment.id,
    ownerId: String(payment.ownerId),
    policyId: String(payment.policyId),
    customerId: String(payment.customerId),
    amount: payment.amount,
    currency: policy.currency,
    policyNumber: policy.policyNumber,
  });
  res.status(201).json({ payment });
};
