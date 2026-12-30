import { Messaging, MulticastMessage } from 'firebase-admin/messaging';
import { getFirebaseMessaging } from '../config/firebase';
import { DeviceToken } from '../models/DeviceToken';

const invalidTokenCodes = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

export interface PushNotification {
  title: string;
  body: string;
  data?: Record<string, string>;
}

interface RegisteredDevice {
  id: string;
  token: string;
}

interface PushServiceDependencies {
  getMessaging: () => Pick<Messaging, 'sendEachForMulticast'>;
  getDevices: (userId: string) => Promise<RegisteredDevice[]>;
  removeDevice: (userId: string, device: RegisteredDevice) => Promise<unknown>;
}

export function createFcmPushService(dependencies: PushServiceDependencies) {
  return async function sendPushToUser(userId: string, notification: PushNotification) {
    const devices = await dependencies.getDevices(userId);
    if (devices.length === 0) return { sent: 0, failed: 0, removedInvalidTokens: 0 };

    const messaging = dependencies.getMessaging();
    let sent = 0;
    let failed = 0;
    let removedInvalidTokens = 0;

    for (let offset = 0; offset < devices.length; offset += 500) {
      const batch = devices.slice(offset, offset + 500);
      const message: MulticastMessage = {
        tokens: batch.map((device) => device.token),
        notification: { title: notification.title, body: notification.body },
        ...(notification.data ? { data: notification.data } : {}),
      };
      const result = await messaging.sendEachForMulticast(message);
      sent += result.successCount;
      failed += result.failureCount;

      for (let index = 0; index < result.responses.length; index += 1) {
        const errorCode = result.responses[index].error?.code;
        if (errorCode && invalidTokenCodes.has(errorCode)) {
          await dependencies.removeDevice(userId, batch[index]);
          removedInvalidTokens += 1;
        }
      }
    }
    return { sent, failed, removedInvalidTokens };
  };
}

export const sendPushToUser = createFcmPushService({
  getMessaging: getFirebaseMessaging,
  getDevices: async (userId) => {
    const devices = await DeviceToken.find({ userId }).select('+token').lean();
    return devices.map((device) => ({ id: String(device._id), token: device.token }));
  },
  removeDevice: (userId, device) => DeviceToken.deleteOne({
    _id: device.id,
    userId,
    token: device.token,
  }),
});
