import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging, Messaging } from 'firebase-admin/messaging';
import { z } from 'zod';

const serviceAccountSchema = z.object({
  project_id: z.string().min(1),
  client_email: z.string().email(),
  private_key: z.string().min(1),
});

export function getFirebaseMessaging(): Messaging {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error('Firebase Admin is not configured');

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    throw new Error('Firebase Admin configuration is invalid');
  }
  const parsed = serviceAccountSchema.safeParse(parsedJson);
  if (!parsed.success) throw new Error('Firebase Admin configuration is invalid');

  try {
    const serviceAccount = {
      projectId: parsed.data.project_id,
      clientEmail: parsed.data.client_email,
      privateKey: parsed.data.private_key.replace(/\\n/g, '\n'),
    };
    const app = getApps().length ? getApp() : initializeApp({ credential: cert(serviceAccount) });
    return getMessaging(app);
  } catch {
    throw new Error('Firebase Admin initialization failed');
  }
}
