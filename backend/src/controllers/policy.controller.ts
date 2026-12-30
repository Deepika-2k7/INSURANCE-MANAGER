import { RequestHandler } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { AuthedRequest } from '../middleware/auth';
import { Customer } from '../models/Customer';
import { Payment } from '../models/Payment';
import { billingFrequencies, Policy } from '../models/Policy';
import { AppError } from '../utils/AppError';
import { sameDay, scheduledDueDates } from '../utils/billing';

const policyInput = z.object({
  customerId: z.string().refine(Types.ObjectId.isValid, 'Invalid customer id'),
  provider: z.string().trim().min(1).max(120),
  type: z.string().trim().min(1).max(120),
  policyNumber: z.string().trim().min(1).max(100),
  premiumAmount: z.number().finite().positive(),
  currency: z.string().trim().length(3).default('INR'),
  billingFrequency: z.enum(billingFrequencies),
  startDate: z.coerce.date(),
  endDate: z.coerce.date().nullable().optional(),
  isActive: z.boolean().optional(),
});
const idSchema = z.string().refine(Types.ObjectId.isValid, 'Invalid id');
const ownerId = (req: Parameters<RequestHandler>[0]) => (req as AuthedRequest).userId as string;
async function findPolicy(id: string) {
  return Policy.findById(id);
}

export const createPolicy: RequestHandler = async (req, res) => {
  const data = policyInput.parse(req.body);
  if (data.endDate && data.endDate < data.startDate) throw new AppError(400, 'endDate must be on or after startDate');
  const customer = await Customer.findOne({ _id: data.customerId, archivedAt: null });
  if (!customer) throw new AppError(404, 'Active customer not found');
  const policy = await Policy.create({ ...data, ownerId: ownerId(req) });
  res.status(201).json({ policy });
};

export const listPolicies: RequestHandler = async (req, res) => {
  const query = z.object({ customerId: z.string().refine(Types.ObjectId.isValid).optional(), active: z.enum(['true', 'false']).optional() }).parse(req.query);
  const filter: Record<string, unknown> = {};
  if (query.customerId) filter.customerId = query.customerId;
  if (query.active) filter.isActive = query.active === 'true';
  const policies = await Policy.find(filter).sort({ startDate: -1 });
  res.json({ policies });
};

export const getPolicy: RequestHandler = async (req, res) => {
  const policy = await findPolicy(idSchema.parse(req.params.id));
  if (!policy) throw new AppError(404, 'Policy not found');
  res.json({ policy });
};

export const updatePolicy: RequestHandler = async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const data = policyInput.omit({ customerId: true }).partial().refine((value) => Object.keys(value).length > 0, 'Provide at least one field').parse(req.body);
  const existing = await Policy.findById(id);
  if (!existing) throw new AppError(404, 'Policy not found');
  const startDate = data.startDate ?? existing.startDate;
  const endDate = data.endDate === undefined ? existing.endDate : data.endDate;
  if (endDate && endDate < startDate) throw new AppError(400, 'endDate must be on or after startDate');
  const policy = await Policy.findByIdAndUpdate(id, data, { new: true, runValidators: true });
  res.json({ policy });
};

export const policyBilling: RequestHandler = async (req, res) => {
  const policy = await findPolicy(idSchema.parse(req.params.id));
  if (!policy) throw new AppError(404, 'Policy not found');
  const today = new Date();
  const nextYear = new Date(today.getTime() + 370 * 24 * 60 * 60 * 1000);
  const through = policy.endDate && policy.endDate < nextYear ? policy.endDate : nextYear;
  const dates = scheduledDueDates(policy.startDate, policy.billingFrequency, through, policy.endDate);
  const payments = await Payment.find({ policyId: policy.id }).sort({ paidAt: -1 });
  const entries = dates.map((dueDate) => {
    const records = payments.filter((payment) => sameDay(payment.dueDate, dueDate));
    const paidAmount = records.reduce((total, payment) => total + payment.amount, 0);
    const status = paidAmount >= policy.premiumAmount ? 'paid' : dueDate < new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())) ? 'overdue' : 'due';
    return { dueDate, premiumAmount: policy.premiumAmount, paidAmount, status, payments: records };
  });
  const next = entries.find((entry) => entry.paidAmount < entry.premiumAmount);
  const status = entries.some((entry) => entry.status === 'overdue') ? 'overdue' : next ? 'due' : 'paid';
  res.json({ policyId: policy.id, status, nextDueDate: next?.dueDate ?? null, installments: entries });
};
