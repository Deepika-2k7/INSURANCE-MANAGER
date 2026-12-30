import cron, { ScheduledTask } from 'node-cron';
import { Notification, NotificationRecord } from '../models/Notification';
import { Payment } from '../models/Payment';
import { Policy } from '../models/Policy';
import { User } from '../models/User';
import { createNotification } from './notification.service';
import { deliverNotificationSafely } from './notificationDelivery.service';
import { sameDay, scheduledDueDates } from '../utils/billing';

const MAX_PUSH_ATTEMPTS = 5;
export const REMINDER_CRON_EXPRESSION = '0 9 * * *';
export const REMINDER_TIME_ZONE = 'Asia/Kolkata';

export function indiaCalendarDay(now: Date): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: REMINDER_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value;
  return new Date(Date.UTC(Number(part('year')), Number(part('month')) - 1, Number(part('day'))));
}

export function reminderStage(dueDate: Date, today: Date, paidAmount: number, premiumAmount: number): 'UPCOMING' | 'DUE' | 'OVERDUE' | null {
  if (paidAmount >= premiumAmount) return null;
  const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);
  if (sameDay(dueDate, tomorrow)) return 'UPCOMING';
  if (sameDay(dueDate, today)) return 'DUE';
  if (dueDate < today) return 'OVERDUE';
  return null;
}

interface PolicyForReminders {
  id: string;
  customerId: string;
  policyNumber: string;
  premiumAmount: number;
  billingFrequency: Parameters<typeof scheduledDueDates>[1];
  startDate: Date;
  endDate?: Date | null;
}
interface PaymentForReminders { dueDate: Date; amount: number }
interface ReminderRecipient { id: string }
interface ReminderDependencies {
  policies: () => Promise<PolicyForReminders[]>;
  payments: (policyId: string) => Promise<PaymentForReminders[]>;
  recipients: () => Promise<ReminderRecipient[]>;
  notificationsToRetry: (limit: number) => Promise<NotificationRecord[]>;
  createNotification: typeof createNotification;
  deliver: typeof deliverNotificationSafely;
}

export function createDailyReminderSweep(dependencies: ReminderDependencies) {
  return async function runDailyReminderSweep(now = new Date()) {
    const retries = await dependencies.notificationsToRetry(200);
    for (const notification of retries) await dependencies.deliver(notification);

    const today = indiaCalendarDay(now);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);
    const [policies, recipients] = await Promise.all([dependencies.policies(), dependencies.recipients()]);
    let created = 0;

    for (const policy of policies) {
      const dueDates = scheduledDueDates(policy.startDate, policy.billingFrequency, tomorrow, policy.endDate);
      const payments = await dependencies.payments(policy.id);
      for (const dueDate of dueDates) {
        const paidAmount = payments
          .filter((payment) => sameDay(payment.dueDate, dueDate))
          .reduce((total, payment) => total + payment.amount, 0);
        const stage = reminderStage(dueDate, today, paidAmount, policy.premiumAmount);
        if (!stage) continue;

        for (const recipient of recipients) {
          const dateKey = dueDate.toISOString().slice(0, 10);
          const result = await dependencies.createNotification({
            recipientUserId: recipient.id,
            policyId: policy.id,
            customerId: policy.customerId,
            title: stage === 'UPCOMING' ? 'Premium due tomorrow' : stage === 'DUE' ? 'Premium due today' : 'Premium overdue',
            message: `An insurance premium installment is ${stage === 'UPCOMING' ? 'due tomorrow' : stage === 'DUE' ? 'due today' : 'overdue'}. Sign in to review policy ${policy.policyNumber}.`,
            type: `PREMIUM_${stage}`,
            dedupeKey: `premium:${policy.id}:${dateKey}:${stage}`,
          });
          if (result.created && result.notification) {
            created += 1;
            await dependencies.deliver(result.notification as unknown as NotificationRecord);
          }
        }
      }
    }
    return { created, retried: retries.length };
  };
}

export const runDailyReminderSweep = createDailyReminderSweep({
  policies: async () => {
    const policies = await Policy.find({ isActive: true }).lean();
    return policies.map((policy) => ({
      id: String(policy._id),
      customerId: String(policy.customerId),
      policyNumber: policy.policyNumber,
      premiumAmount: policy.premiumAmount,
      billingFrequency: policy.billingFrequency,
      startDate: policy.startDate,
      endDate: policy.endDate,
    }));
  },
  payments: async (policyId) => {
    const payments = await Payment.find({ policyId }).select('dueDate amount').lean();
    return payments.map((payment) => ({ dueDate: payment.dueDate, amount: payment.amount }));
  },
  recipients: async () => {
    const users = await User.find({ isActive: true, role: { $in: ['ADMIN', 'CLIENT'] } }).select('_id').lean();
    return users.map((user) => ({ id: String(user._id) }));
  },
  notificationsToRetry: async (limit) => NotificationForRetry(limit),
  createNotification,
  deliver: deliverNotificationSafely,
});

async function NotificationForRetry(limit: number): Promise<NotificationRecord[]> {
  return Notification.find({
    pushStatus: { $in: ['PENDING', 'FAILED'] },
    pushAttempts: { $lt: MAX_PUSH_ATTEMPTS },
  }).sort({ createdAt: 1 }).limit(limit) as unknown as Promise<NotificationRecord[]>;
}

export function startReminderScheduler(): ScheduledTask {
  return cron.schedule(REMINDER_CRON_EXPRESSION, () => {
    void runDailyReminderSweep().catch(() => {
      // Keep scheduler failures out of logs; failed notifications remain available for retry.
    });
  }, { timezone: REMINDER_TIME_ZONE, noOverlap: true });
}
