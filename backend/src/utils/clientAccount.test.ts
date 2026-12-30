import assert from 'node:assert/strict';
import test from 'node:test';
import { assertClientSlotAvailable, clientAccountInput } from './clientAccount';

test('CLIENT creation requires exactly one ADMIN and zero other accounts', () => {
  assert.doesNotThrow(() => assertClientSlotAvailable({ admins: 1, clients: 0, total: 1 }));
  assert.throws(() => assertClientSlotAvailable({ admins: 0, clients: 0, total: 0 }));
  assert.throws(() => assertClientSlotAvailable({ admins: 2, clients: 0, total: 2 }));
  assert.throws(() => assertClientSlotAvailable({ admins: 1, clients: 1, total: 2 }));
  assert.throws(() => assertClientSlotAvailable({ admins: 1, clients: 0, total: 2 }));
});

test('CLIENT CLI input validates and normalizes email without exposing password', () => {
  const parsed = clientAccountInput.safeParse({
    CLIENT_NAME: 'Insurance Agent',
    CLIENT_EMAIL: 'Agent@Example.com',
    CLIENT_PASSWORD: 'correct-horse-battery-staple',
  });
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.CLIENT_EMAIL, 'agent@example.com');
    assert.equal(parsed.data.CLIENT_PASSWORD, 'correct-horse-battery-staple');
  }
  assert.equal(clientAccountInput.safeParse({
    CLIENT_NAME: 'Insurance Agent',
    CLIENT_EMAIL: 'not-an-email',
    CLIENT_PASSWORD: 'correct-horse-battery-staple',
  }).success, false);
  assert.equal(clientAccountInput.safeParse({
    CLIENT_NAME: 'Insurance Agent',
    CLIENT_EMAIL: 'agent@example.com',
    CLIENT_PASSWORD: 'short',
  }).success, false);
});
