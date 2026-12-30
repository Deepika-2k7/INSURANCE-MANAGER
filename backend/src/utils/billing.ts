import { BillingFrequency } from '../models/Policy';

const monthsByFrequency: Record<BillingFrequency, number> = {
  monthly: 1,
  quarterly: 3,
  semiannual: 6,
  annual: 12,
};

export function addBillingPeriods(start: Date, frequency: BillingFrequency, periods: number): Date {
  const monthIndex = start.getUTCMonth() + monthsByFrequency[frequency] * periods;
  const year = start.getUTCFullYear() + Math.floor(monthIndex / 12);
  const month = monthIndex % 12;
  const day = Math.min(start.getUTCDate(), new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
  return new Date(Date.UTC(year, month, day));
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getUTCFullYear() === b.getUTCFullYear()
    && a.getUTCMonth() === b.getUTCMonth()
    && a.getUTCDate() === b.getUTCDate();
}

export function scheduledDueDates(start: Date, frequency: BillingFrequency, through: Date, endDate?: Date | null): Date[] {
  const dates: Date[] = [];
  for (let period = 0; period < 6000; period += 1) {
    const dueDate = addBillingPeriods(start, frequency, period);
    if (dueDate > through || (endDate && dueDate > endDate)) break;
    dates.push(dueDate);
  }
  return dates;
}
