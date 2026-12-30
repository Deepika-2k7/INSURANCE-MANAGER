import assert from 'node:assert/strict';
import test from 'node:test';
import { Notification } from '../models/Notification';
import { listNotifications, markNotificationRead, unreadNotificationCount } from '../controllers/notification.controller';
import { createNotification, notificationRecipientFilter } from './notification.service';

test('notification access filters by recipient user id', () => {
  assert.deepEqual(notificationRecipientFilter('user-123'), { recipientUserId: 'user-123' });
});

test('notification model has a unique recipient and dedupe-key index', () => {
  const uniqueIndex = Notification.schema.indexes().find(([keys, options]) =>
    options?.unique === true && keys.recipientUserId === 1 && keys.dedupeKey === 1
  );
  assert.ok(uniqueIndex);
});

test('notification creation uses an idempotent recipient and dedupe-key upsert', async () => {
  const model = Notification as any;
  const originalUpdate = model.updateOne;
  const originalFind = model.findOne;
  let observed: any;
  let observedFind: any;
  try {
    model.updateOne = (...args: any[]) => { observed = args; return Promise.resolve({ upsertedCount: 1 }); };
    model.findOne = (filter: any) => { observedFind = filter; return Promise.resolve({ id: 'notification-1' }); };
    const input = {
      recipientUserId: 'user-123',
      customerId: 'customer-1',
      title: 'Policy due',
      message: 'Payment is due soon.',
      type: 'POLICY_DUE',
      dedupeKey: 'policy-1:due:2026-04-01',
    };
    const result = await createNotification(input);
    assert.deepEqual(observed[0], { recipientUserId: input.recipientUserId, dedupeKey: input.dedupeKey });
    assert.deepEqual(observed[1], { $setOnInsert: input });
    assert.deepEqual(observed[2], { upsert: true, setDefaultsOnInsert: true });
    assert.deepEqual(observedFind, observed[0]);
    assert.equal(result.created, true);
    assert.equal(result.notification?.id, 'notification-1');
  } finally {
    model.updateOne = originalUpdate;
    model.findOne = originalFind;
  }
});

test('notification list is scoped to the authenticated recipient', async () => {
  const model = Notification as any;
  const original = model.find;
  let observedFilter: any;
  try {
    model.find = (filter: any) => {
      observedFilter = filter;
      return { sort: () => ({ limit: async () => [] }) };
    };
    let response: any;
    await listNotifications(
      { query: { unreadOnly: 'true' }, userId: 'client-a' } as any,
      { json(value: unknown) { response = value; return this; } } as any,
      (() => undefined) as any
    );
    assert.deepEqual(observedFilter, { recipientUserId: 'client-a', isRead: false });
    assert.deepEqual(response, { notifications: [] });
  } finally {
    model.find = original;
  }
});

test('unread count and mark-read queries are scoped to the authenticated recipient', async () => {
  const model = Notification as any;
  const originalCount = model.countDocuments;
  const originalFindOne = model.findOne;
  const originalUpdate = model.findOneAndUpdate;
  let countFilter: any;
  let readFilter: any;
  let updateFilter: any;
  try {
    model.countDocuments = async (filter: any) => { countFilter = filter; return 3; };
    model.findOne = async (filter: any) => { readFilter = filter; return { isRead: false }; };
    model.findOneAndUpdate = async (filter: any) => { updateFilter = filter; return { isRead: true }; };
    let countResponse: any;
    let readResponse: any;
    await unreadNotificationCount(
      { userId: 'client-a' } as any,
      { json(value: unknown) { countResponse = value; return this; } } as any,
      (() => undefined) as any
    );
    await markNotificationRead(
      { params: { id: '507f1f77bcf86cd799439011' }, userId: 'client-a' } as any,
      { json(value: unknown) { readResponse = value; return this; } } as any,
      (() => undefined) as any
    );
    assert.deepEqual(countFilter, { recipientUserId: 'client-a', isRead: false });
    assert.deepEqual(countResponse, { unreadCount: 3 });
    assert.deepEqual(readFilter, { _id: '507f1f77bcf86cd799439011', recipientUserId: 'client-a' });
    assert.deepEqual(updateFilter, readFilter);
    assert.equal(readResponse.notification.isRead, true);
  } finally {
    model.countDocuments = originalCount;
    model.findOne = originalFindOne;
    model.findOneAndUpdate = originalUpdate;
  }
});

test('a user cannot mark another recipient’s notification as read', async () => {
  const model = Notification as any;
  const original = model.findOne;
  try {
    model.findOne = async () => null;
    await assert.rejects(
      async () => { await markNotificationRead(
        { params: { id: '507f1f77bcf86cd799439011' }, userId: 'client-a' } as any,
        { json() { return this; } } as any,
        (() => undefined) as any
      ); },
      (error: any) => error.status === 404
    );
  } finally {
    model.findOne = original;
  }
});
