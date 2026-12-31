import { RequestHandler } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { AuthedRequest } from '../middleware/auth';
import { Notification } from '../models/Notification';
import { AppError } from '../utils/AppError';
import { notificationRecipientFilter } from '../services/notification.service';
import { PushNotification, sendPushToUser } from '../services/fcm.service';

const userId = (req: Parameters<RequestHandler>[0]) => (req as AuthedRequest).userId as string;
const idSchema = z.string().refine(Types.ObjectId.isValid, 'Invalid notification id');

const testPush: PushNotification = {
  title: 'Test Push Notification',
  body: 'Your Insurance Manager push notifications are working!',
};

type TestPushSender = typeof sendPushToUser;

export function createTestPushHandler(send: TestPushSender = sendPushToUser): RequestHandler {
  return async (req, res) => {
    try {
      const result = await send(userId(req), testPush);
      if (result.sent === 0 && result.failed === 0) {
        res.status(404).json({ success: false, message: 'No registered devices were found for this admin account.' });
        return;
      }
      if (result.sent === 0) {
        res.status(502).json({ success: false, message: 'The test push could not be delivered.' });
        return;
      }
      res.status(200).json({
        success: true,
        message: result.failed > 0 ? 'The test push was sent to some registered devices.' : 'The test push was sent.',
        sent: result.sent,
        failed: result.failed,
      });
    } catch {
      res.status(502).json({ success: false, message: 'The test push could not be delivered.' });
    }
  };
}

export const sendTestPush: RequestHandler = createTestPushHandler();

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
