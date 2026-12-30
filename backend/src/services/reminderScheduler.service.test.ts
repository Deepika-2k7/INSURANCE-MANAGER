import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDailyReminderSweep,
  indiaCalendarDay,
  reminderStage,
  REMINDER_CRON_EXPRESSION,
  REMINDER_TIME_ZONE,
} from './reminderScheduler.service';

test('daily reminder schedule is 9 AM Asia/Kolkata', () => {
  assert.equal(REMINDER_CRON_EXPRESSION, '0 9 * * *');
  assert.equal(REMINDER_TIME_ZONE, 'Asia/Kolkata');
});

test('reminder stage identifies upcoming, due-today, overdue, and paid installments', () => {
  const today = new Date('2026-04-08T00:00:00.000Z');
  assert.equal(reminderStage(new Date('2026-04-09T00:00:00.000Z'), today, 0, 100), 'UPCOMING');
  assert.equal(reminderStage(today, today, 0, 100), 'DUE');
  assert.equal(reminderStage(new Date('2026-04-07T00:00:00.000Z'), today, 25, 100), 'OVERDUE');
  assert.equal(reminderStage(today, today, 100, 100), null);
});

test('daily sweep creates one deduplicated reminder per stage, policy, and recipient', async () => {
  const createdNotifications: any[] = [];
  const delivered: any[] = [];
  const runSweep = createDailyReminderSweep({
    policies: async () => [
      {
        id: 'policy-overdue',
        customerId: 'customer-1',
        policyNumber: 'POL-OVERDUE',
        premiumAmount: 100,
        billingFrequency: 'monthly',
        startDate: new Date('2026-04-07T00:00:00.000Z'),
      },
      {
        id: 'policy-upcoming',
        customerId: 'customer-1',
        policyNumber: 'POL-UPCOMING',
        premiumAmount: 100,
        billingFrequency: 'monthly',
        startDate: new Date('2026-04-09T00:00:00.000Z'),
      },
    ],
    payments: async (policyId) => policyId === 'policy-overdue'
      ? [{ dueDate: new Date('2026-04-07T00:00:00.000Z'), amount: 25 }]
      : [],
    recipients: async () => [{ id: 'admin-1' }, { id: 'client-1' }],
    notificationsToRetry: async () => [],
    createNotification: async (input: any) => {
      createdNotifications.push(input);
      return { created: true, notification: { ...input, _id: `n-${createdNotifications.length}`, pushStatus: 'PENDING', pushAttempts: 0 } as any };
    },
    deliver: async (notification: any) => { delivered.push(notification); },
  });

  const result = await runSweep(new Date('2026-04-08T04:00:00.000Z'));
  assert.equal(result.created, 4);
  assert.deepEqual(new Set(createdNotifications.map((item) => item.type)), new Set(['PREMIUM_OVERDUE', 'PREMIUM_UPCOMING']));
  assert.equal(new Set(createdNotifications.map((item) => item.dedupeKey)).size, 2);
  assert.equal(delivered.length, 4);
});

test('India calendar day is derived from the configured timezone', () => {
  assert.equal(indiaCalendarDay(new Date('2026-04-08T18:45:00.000Z')).toISOString(), '2026-04-09T00:00:00.000Z');
});
