import { NewNotification, Notification } from '../models/Notification';

export function notificationRecipientFilter(userId: string) {
  return { recipientUserId: userId };
}

/** Idempotently return the existing notification or insert it once per recipient/key. */
export async function createNotification(input: NewNotification) {
  const filter = { recipientUserId: input.recipientUserId, dedupeKey: input.dedupeKey };
  let created = false;
  try {
    const result = await Notification.updateOne(
      filter,
      { $setOnInsert: input },
      { upsert: true, setDefaultsOnInsert: true }
    );
    created = result.upsertedCount === 1;
  } catch (error) {
    if (!error || typeof error !== 'object' || !('code' in error) || error.code !== 11000) throw error;
  }
  return { notification: await Notification.findOne(filter), created };
}
