import assert from 'node:assert/strict';
import test from 'node:test';
import { Messaging } from 'firebase-admin/messaging';
import { getFirebaseMessaging } from '../config/firebase';
import { createFcmPushService } from './fcm.service';

test('FCM sender delivers to a user’s registered devices and removes invalid tokens only', async () => {
  const devices = [
    { id: 'device-valid', token: 'valid-token' },
    { id: 'device-expired', token: 'expired-token' },
    { id: 'device-temporary', token: 'temporary-token' },
  ];
  let observedUserId = '';
  let sentMessage: any;
  const removed: Array<{ userId: string; id: string; token: string }> = [];
  const sendPush = createFcmPushService({
    getDevices: async (userId) => { observedUserId = userId; return devices; },
    getMessaging: () => ({
      sendEachForMulticast: async (message: any) => {
        sentMessage = message;
        return {
          successCount: 1,
          failureCount: 2,
          responses: [
            { success: true },
            { success: false, error: { code: 'messaging/registration-token-not-registered' } },
            { success: false, error: { code: 'messaging/server-unavailable' } },
          ],
        };
      },
    } as unknown as Messaging),
    removeDevice: async (userId, device) => { removed.push({ userId, ...device }); },
  });

  const result = await sendPush('client-user-id', {
    title: 'Policy update',
    body: 'Your policy information is ready.',
    data: { kind: 'policy' },
  });
  assert.equal(observedUserId, 'client-user-id');
  assert.deepEqual(sentMessage.tokens, devices.map((device) => device.token));
  assert.deepEqual(sentMessage.data, { kind: 'policy' });
  assert.deepEqual(result, { sent: 1, failed: 2, removedInvalidTokens: 1 });
  assert.deepEqual(removed, [{ userId: 'client-user-id', ...devices[1] }]);
});

test('FCM sender does not initialize Firebase when a user has no registered devices', async () => {
  let initialized = false;
  const sendPush = createFcmPushService({
    getDevices: async () => [],
    getMessaging: () => { initialized = true; throw new Error('should not initialize'); },
    removeDevice: async () => undefined,
  });
  assert.deepEqual(await sendPush('admin-user-id', { title: 'Hi', body: 'Hello' }), {
    sent: 0,
    failed: 0,
    removedInvalidTokens: 0,
  });
  assert.equal(initialized, false);
});

test('Firebase configuration errors never include the supplied credential value', () => {
  const original = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const sentinel = 'credential-secret-that-must-not-appear';
  try {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = sentinel;
    assert.throws(
      () => getFirebaseMessaging(),
      (error: any) => !error.message.includes(sentinel)
    );
  } finally {
    if (original === undefined) delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    else process.env.FIREBASE_SERVICE_ACCOUNT_JSON = original;
  }
});
