import assert from 'node:assert/strict';
import test from 'node:test';
import { DeviceToken } from '../models/DeviceToken';
import { registerDeviceToken, removeDeviceToken } from './deviceToken.service';

test('device tokens have a global unique token index and allow multiple per user', () => {
  const indexes = DeviceToken.schema.indexes();
  assert.ok(indexes.some(([keys, options]) => keys.token === 1 && options?.unique === true));
  assert.equal(indexes.some(([keys, options]) => keys.userId === 1 && options?.unique === true), false);
  assert.equal(DeviceToken.schema.path('token').options.select, false);
});

test('registration associates token with the authenticated user and upserts by token', async () => {
  const model = DeviceToken as any;
  const original = model.findOneAndUpdate;
  let observed: any;
  try {
    model.findOneAndUpdate = (...args: any[]) => { observed = args; return Promise.resolve({ id: 'device-1' }); };
    await registerDeviceToken('user-a', 'opaque-fcm-token', 'android');
    assert.deepEqual(observed[0], { token: 'opaque-fcm-token', userId: 'user-a' });
    assert.equal(observed[1].$set.userId, 'user-a');
    assert.equal(observed[1].$set.platform, 'android');
    assert.deepEqual(observed[2], { upsert: true, new: true, setDefaultsOnInsert: true });
  } finally {
    model.findOneAndUpdate = original;
  }
});

test('registration does not transfer a token from another account', async () => {
  const model = DeviceToken as any;
  const originalUpsert = model.findOneAndUpdate;
  const originalFind = model.findOne;
  try {
    model.findOneAndUpdate = async () => { throw { code: 11000 }; };
    model.findOne = async () => ({ userId: 'user-b' });
    await assert.rejects(
      registerDeviceToken('user-a', 'opaque-fcm-token', 'ios'),
      (error: any) => error.status === 409
    );
  } finally {
    model.findOneAndUpdate = originalUpsert;
    model.findOne = originalFind;
  }
});

test('removal is scoped by both device token id and authenticated user id', async () => {
  const model = DeviceToken as any;
  const original = model.findOneAndDelete;
  let observed: any;
  try {
    model.findOneAndDelete = (filter: any) => { observed = filter; return Promise.resolve(null); };
    await removeDeviceToken('user-a', 'device-id');
    assert.deepEqual(observed, { _id: 'device-id', userId: 'user-a' });
  } finally {
    model.findOneAndDelete = original;
  }
});
