import { DevicePlatform, DeviceToken } from '../models/DeviceToken';
import { AppError } from '../utils/AppError';

export async function registerDeviceToken(userId: string, token: string, platform: DevicePlatform) {
  const update = { $set: { userId, platform, lastRegisteredAt: new Date() } };
  try {
    return await DeviceToken.findOneAndUpdate(
      { token, userId },
      update,
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    // Retry a concurrent upsert collision against the unique token index as an update.
    if (!error || typeof error !== 'object' || !('code' in error) || error.code !== 11000) throw error;
    const existing = await DeviceToken.findOne({ token });
    if (!existing || String(existing.userId) !== String(userId)) {
      throw new AppError(409, 'Device token is already registered to another account');
    }
    return DeviceToken.findOneAndUpdate({ token, userId }, update, { new: true });
  }
}

export function removeDeviceToken(userId: string, deviceTokenId: string) {
  return DeviceToken.findOneAndDelete({ _id: deviceTokenId, userId });
}
