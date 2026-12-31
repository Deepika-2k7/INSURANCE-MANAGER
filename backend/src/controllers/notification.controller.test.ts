import assert from 'node:assert/strict';
import test from 'node:test';
import { Response } from 'express';
import { createTestPushHandler } from './notification.controller';

function responseRecorder() {
  let statusCode = 200;
  let body: unknown;
  const response = {
    status(code: number) { statusCode = code; return this; },
    json(value: unknown) { body = value; return this; },
  } as Response;
  return { response, get statusCode() { return statusCode; }, get body() { return body; } };
}

test('test push sends the fixed message to the authenticated admin and returns safe delivery counts', async () => {
  let recipient = '';
  let message: unknown;
  const handler = createTestPushHandler(async (userId, notification) => {
    recipient = userId;
    message = notification;
    return { sent: 1, failed: 0, removedInvalidTokens: 0 };
  });
  const result = responseRecorder();

  await handler({ userId: 'admin-user-id' } as any, result.response, (() => undefined) as any);

  assert.equal(recipient, 'admin-user-id');
  assert.deepEqual(message, {
    title: 'Test Push Notification',
    body: 'Your Insurance Manager push notifications are working!',
  });
  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body, { success: true, message: 'The test push was sent.', sent: 1, failed: 0 });
  assert.doesNotMatch(JSON.stringify(result.body), /token|credential|secret/i);
});

test('test push reports when the admin has no registered devices', async () => {
  const handler = createTestPushHandler(async () => ({ sent: 0, failed: 0, removedInvalidTokens: 0 }));
  const result = responseRecorder();

  await handler({ userId: 'admin-user-id' } as any, result.response, (() => undefined) as any);

  assert.equal(result.statusCode, 404);
  assert.deepEqual(result.body, { success: false, message: 'No registered devices were found for this admin account.' });
});

test('test push reports partial delivery without exposing FCM details', async () => {
  const handler = createTestPushHandler(async () => ({ sent: 1, failed: 1, removedInvalidTokens: 0 }));
  const result = responseRecorder();

  await handler({ userId: 'admin-user-id' } as any, result.response, (() => undefined) as any);

  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body, { success: true, message: 'The test push was sent to some registered devices.', sent: 1, failed: 1 });
});

test('test push returns a generic failure when FCM throws', async () => {
  const handler = createTestPushHandler(async () => { throw new Error('private-token-and-credential-detail'); });
  const result = responseRecorder();

  await handler({ userId: 'admin-user-id' } as any, result.response, (() => undefined) as any);

  assert.equal(result.statusCode, 502);
  assert.deepEqual(result.body, { success: false, message: 'The test push could not be delivered.' });
  assert.doesNotMatch(JSON.stringify(result.body), /private-token|credential|secret/i);
});
