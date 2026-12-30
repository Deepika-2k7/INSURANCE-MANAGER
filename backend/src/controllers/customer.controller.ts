import { RequestHandler } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { AuthedRequest } from '../middleware/auth';
import { Customer } from '../models/Customer';
import { AppError } from '../utils/AppError';

const customerInput = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(1).max(30),
  email: z.string().trim().email().max(254).optional().or(z.literal('')),
  address: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(2000).optional(),
});
const ownerId = (req: Parameters<RequestHandler>[0]) => (req as AuthedRequest).userId as string;
const idSchema = z.string().refine(Types.ObjectId.isValid, 'Invalid id');

export const createCustomer: RequestHandler = async (req, res) => {
  const data = customerInput.parse(req.body);
  const customer = await Customer.create({ ...data, email: data.email || undefined, ownerId: ownerId(req) });
  res.status(201).json({ customer });
};

export const listCustomers: RequestHandler = async (req, res) => {
  const query = z.object({ search: z.string().trim().max(120).optional(), includeArchived: z.enum(['true', 'false']).optional() }).parse(req.query);
  const filter: Record<string, unknown> = {};
  if (query.includeArchived !== 'true') filter.archivedAt = null;
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [{ name: { $regex: escaped, $options: 'i' } }, { phone: { $regex: escaped, $options: 'i' } }];
  }
  const customers = await Customer.find(filter).sort({ name: 1 });
  res.json({ customers });
};

export const getCustomer: RequestHandler = async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const customer = await Customer.findById(id);
  if (!customer) throw new AppError(404, 'Customer not found');
  res.json({ customer });
};

export const updateCustomer: RequestHandler = async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const data = customerInput.partial().refine((value) => Object.keys(value).length > 0, 'Provide at least one field').parse(req.body);
  const update: Record<string, unknown> = { ...data };
  if (data.email === '') {
    delete update.email;
    update.$unset = { email: 1 };
  }
  const customer = await Customer.findOneAndUpdate({ _id: id }, update, { new: true, runValidators: true });
  if (!customer) throw new AppError(404, 'Customer not found');
  res.json({ customer });
};

async function setArchived(req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1], archived: boolean) {
  const id = idSchema.parse(req.params.id);
  const customer = await Customer.findOneAndUpdate(
    { _id: id },
    { archivedAt: archived ? new Date() : null },
    { new: true }
  );
  if (!customer) throw new AppError(404, 'Customer not found');
  res.json({ customer });
}

export const archiveCustomer: RequestHandler = (req, res) => setArchived(req, res, true);
export const restoreCustomer: RequestHandler = (req, res) => setArchived(req, res, false);
