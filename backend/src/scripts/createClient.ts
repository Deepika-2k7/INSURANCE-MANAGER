import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB } from '../config/db';
import { User } from '../models/User';
import { assertClientSlotAvailable, clientAccountInput } from '../utils/clientAccount';

async function createClientAccount(): Promise<void> {
  const parsed = clientAccountInput.safeParse(process.env);
  if (!parsed.success) {
    throw new Error('Set valid CLIENT_NAME, CLIENT_EMAIL, and CLIENT_PASSWORD values before running this command.');
  }
  const { CLIENT_NAME, CLIENT_EMAIL, CLIENT_PASSWORD } = parsed.data;

  try {
    await connectDB();
    // Enforce the single-CLIENT invariant at MongoDB level, including concurrent CLI runs.
    await User.createIndexes();
    const [admins, clients, total] = await Promise.all([
      User.countDocuments({ role: 'ADMIN' }),
      User.countDocuments({ role: 'CLIENT' }),
      User.countDocuments({}),
    ]);
    assertClientSlotAvailable({ admins, clients, total });

    const passwordHash = await bcrypt.hash(CLIENT_PASSWORD, 12);
    await User.create({
      name: CLIENT_NAME,
      email: CLIENT_EMAIL,
      passwordHash,
      role: 'CLIENT',
      isActive: true,
    });
    console.log('CLIENT account created.');
  } finally {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  }
}

if (require.main === module) {
  createClientAccount().catch(() => {
    // Do not log database errors or input values; either could contain account details.
    console.error('CLIENT account creation failed. Check the account state and CLI configuration.');
    process.exitCode = 1;
  });
}
