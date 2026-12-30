import { RequestHandler } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { AuthedRequest } from '../middleware/auth';
import { devicePlatforms } from '../models/DeviceToken';
import { AppError } from '../utils/AppError';
import { registerDeviceToken, removeDeviceToken } from '../services/deviceToken.service';

const registrationSchema = z.object({
  token: z.string().trim().min(1).max(4096),
  platform: z.enum(devicePlatforms),
});
const idSchema = z.string().refine(Types.ObjectId.isValid, 'Invalid device token id');
const userId = (req: Parameters<RequestHandler>[0]) => (req as AuthedRequest).userId as string;

export const registerDeviceTokenHandler: RequestHandler = async (req, res) => {
  const input = registrationSchema.parse(req.body);
  const deviceToken = await registerDeviceToken(userId(req), input.token, input.platform);
  if (!deviceToken) throw new AppError(500, 'Unable to register device token');
  res.status(200).json({
    device: {
      id: deviceToken.id,
      platform: deviceToken.platform,
      lastRegisteredAt: deviceToken.lastRegisteredAt,
    },
  });
};

export const removeDeviceTokenHandler: RequestHandler = async (req, res) => {
  const deviceTokenId = idSchema.parse(req.params.id);
  const device = await removeDeviceToken(userId(req), deviceTokenId);
  if (!device) throw new AppError(404, 'Device token not found');
  res.status(204).end();
};
