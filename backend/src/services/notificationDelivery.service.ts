import { NewNotification, Notification, NotificationRecord } from '../models/Notification';
import { PushNotification, sendPushToUser } from './fcm.service';
import { createNotification } from './notification.service';

const MAX_PUSH_ATTEMPTS = 5;

interface DeliveryDependencies {
  send: (userId: string, notification: PushNotification) => Promise<{ sent: number; failed: number; removedInvalidTokens: number }>;
  update: (filter: Record<string, unknown>, update: Record<string, unknown>) => Promise<unknown>;
}

export function createNotificationDelivery(dependencies: DeliveryDependencies) {
  return async function deliverNotification(notification: NotificationRecord): Promise<'SENT' | 'FAILED' | 'SKIPPED'> {
    if (notification.pushStatus === 'SENT' || notification.pushAttempts >= MAX_PUSH_ATTEMPTS) return 'SKIPPED';
    try {
      await dependencies.update(
        { _id: notification._id, pushStatus: { $ne: 'SENT' } },
        { $inc: { pushAttempts: 1 }, $set: { pushStatus: 'PENDING', lastPushAttemptAt: new Date() } }
      );
      const result = await dependencies.send(String(notification.recipientUserId), {
        title: notification.title,
        body: notification.message,
        data: { notificationId: String(notification._id), type: notification.type },
      });
      const status = result.sent > 0 ? 'SENT' : 'FAILED';
      await dependencies.update(
        { _id: notification._id },
        { $set: { pushStatus: status, pushSentAt: status === 'SENT' ? new Date() : null } }
      );
      return status;
    } catch {
      try {
        await dependencies.update(
          { _id: notification._id, pushStatus: { $ne: 'SENT' } },
          { $set: { pushStatus: 'FAILED', pushSentAt: null } }
        );
      } catch {
        // The notification remains stored and can be retried by the daily sweep.
      }
      return 'FAILED';
    }
  };
}

export const deliverNotification = createNotificationDelivery({
  send: sendPushToUser,
  update: (filter, update) => Notification.updateOne(filter, update),
});

export async function deliverNotificationSafely(notification: NotificationRecord | null | undefined): Promise<void> {
  if (!notification) return;
  await deliverNotification(notification);
}

export async function createAndDeliverNotificationSafely(input: NewNotification): Promise<void> {
  try {
    const result = await createNotification(input);
    if (result.notification) await deliverNotificationSafely(result.notification as unknown as NotificationRecord);
  } catch {
    // Delivery is best-effort; callers such as payment recording must remain successful.
  }
}

export function paymentConfirmationNotification(payment: {
  id: string;
  ownerId: string;
  policyId: string;
  customerId: string;
  amount: number;
  currency: string;
  policyNumber: string;
}): NewNotification {
  return {
    recipientUserId: payment.ownerId,
    policyId: payment.policyId,
    customerId: payment.customerId,
    title: 'Payment recorded',
    message: `A payment of ${payment.amount} ${payment.currency} was recorded for policy ${payment.policyNumber}.`,
    type: 'PAYMENT_CONFIRMATION',
    dedupeKey: `payment-confirmation:${payment.id}`,
  };
}

export async function notifyPaymentConfirmationSafely(payment: Parameters<typeof paymentConfirmationNotification>[0]): Promise<void> {
  await createAndDeliverNotificationSafely(paymentConfirmationNotification(payment));
}
