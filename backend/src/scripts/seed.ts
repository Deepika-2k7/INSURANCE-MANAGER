
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB } from '../config/db';
import { User } from '../models/User';

async function seed() {
  const { OWNER_NAME, OWNER_EMAIL, OWNER_PASSWORD } = process.env;

  if (!OWNER_EMAIL || !OWNER_PASSWORD || !OWNER_NAME) {
    throw new Error('Set OWNER_NAME, OWNER_EMAIL and OWNER_PASSWORD in .env first');
  }

  await connectDB();

  const existing = await User.findOne({
    email: OWNER_EMAIL.toLowerCase(),
  });

  if (existing) {
    if (existing.role !== 'ADMIN') {
      throw new Error('OWNER_EMAIL must match the existing ADMIN account.');
    }
    console.log('ADMIN account already exists; no account changes made.');
  } else {
    const accountCount = await User.countDocuments({});
    if (accountCount !== 0) {
      throw new Error('ADMIN creation is allowed only when no user accounts exist.');
    }
    const passwordHash = await bcrypt.hash(OWNER_PASSWORD, 12);

    await User.create({
      name: OWNER_NAME,
      email: OWNER_EMAIL,
      passwordHash,
      role: 'ADMIN',
    });

    console.log(`Admin created: ${OWNER_EMAIL}`);
  }

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
