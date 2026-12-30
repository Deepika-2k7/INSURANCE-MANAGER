import { RequestHandler } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { AuthedRequest } from '../middleware/auth';
import { Notification } from '../models/Notification';
import { AppError } from '../utils/AppError';
import { notificationRecipientFilter } from '../services/notification.service';

const userId = (req: Parameters<RequestHandler>[0]) => (req as AuthedRequest).userId as string;
const idSchema = z.string().refine(Types.ObjectId.isValid, 'Invalid notification id');

export const listNotifications: RequestHandler = async (req, res) => {
  const query = z.object({
    unreadOnly: z.enum(['true', 'false']).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  }).parse(req.query);
  const filter: Record<string, unknown> = notificationRecipientFilter(userId(req));
  if (query.unreadOnly === 'true') filter.isRead = false;
  const notifications = await Notification.find(filter).sort({ createdAt: -1 }).limit(query.limit);
  res.json({ notifications });
};

export const unreadNotificationCount: RequestHandler = async (req, res) => {
  const unreadCount = await Notification.countDocuments({
    ...notificationRecipientFilter(userId(req)),
    isRead: false,
  });
  res.json({ unreadCount });
};

export const markNotificationRead: RequestHandler = async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const filter = { _id: id, ...notificationRecipientFilter(userId(req)) };
  let notification = await Notification.findOne(filter);
  if (!notification) throw new AppError(404, 'Notification not found');
  if (!notification.isRead) {
    notification = await Notification.findOneAndUpdate(
      filter,
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    );
  }
  if (!notification) throw new AppError(404, 'Notification not found');
  res.json({ notification });
};
