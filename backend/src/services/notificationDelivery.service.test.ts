import assert from 'node:assert/strict';
import test from 'node:test';
import { createNotificationDelivery, paymentConfirmationNotification } from './notificationDelivery.service';

const baseNotification: any = {
  _id: 'notification-1',
  recipientUserId: 'client-user',
  title: 'Premium due',
  message: 'Payment is due.',
  type: 'PREMIUM_DUE',
  pushStatus: 'PENDING',
  pushAttempts: 0,
};

test('notification delivery records successful FCM delivery', async () => {
  const updates: any[] = [];
  let recipient = '';
  const deliver = createNotificationDelivery({
    send: async (userId) => { recipient = userId; return { sent: 1, failed: 0, removedInvalidTokens: 0 }; },
    update: async (filter, update) => { updates.push({ filter, update }); },
  });
  assert.equal(await deliver(baseNotification), 'SENT');
  assert.equal(recipient, 'client-user');
  assert.equal(updates[1].update.$set.pushStatus, 'SENT');
  assert.ok(updates[1].update.$set.pushSentAt instanceof Date);
});

test('notification delivery failures are recorded without throwing', async () => {
  const updates: any[] = [];
  const deliver = createNotificationDelivery({
    send: async () => { throw new Error('mock FCM failure'); },
    update: async (filter, update) => { updates.push({ filter, update }); },
  });
  assert.equal(await deliver(baseNotification), 'FAILED');
  assert.equal(updates.at(-1).update.$set.pushStatus, 'FAILED');
});

test('payment confirmation notifications target the recording account and dedupe by payment', () => {
  const notification = paymentConfirmationNotification({
    id: 'payment-1',
    ownerId: 'admin-user',
    policyId: 'policy-1',
    customerId: 'customer-1',
    amount: 80,
    currency: 'INR',
    policyNumber: 'POL-1',
  });
  assert.equal(notification.recipientUserId, 'admin-user');
  assert.equal(notification.dedupeKey, 'payment-confirmation:payment-1');
  assert.equal(notification.type, 'PAYMENT_CONFIRMATION');
});
