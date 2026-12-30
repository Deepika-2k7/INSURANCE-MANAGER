import { z } from 'zod';

export const clientAccountInput = z.object({
  CLIENT_NAME: z.string().trim().min(1).max(120),
  CLIENT_EMAIL: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  CLIENT_PASSWORD: z.string()
    .min(12)
    .refine((password) => Buffer.byteLength(password, 'utf8') <= 72, 'Password is too long'),
});

export function assertClientSlotAvailable(counts: { admins: number; clients: number; total: number }): void {
  if (counts.admins !== 1 || counts.clients !== 0 || counts.total !== 1) {
    throw new Error('CLIENT creation requires exactly one existing ADMIN and no other accounts.');
  }
}
