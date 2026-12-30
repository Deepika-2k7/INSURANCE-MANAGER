import 'dotenv/config';
import { createApp } from './app';
import { connectDB } from './config/db';
import { startReminderScheduler } from './services/reminderScheduler.service';

async function start() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be set and at least 32 characters long');
  }
  await connectDB();
  startReminderScheduler();
  const port = Number(process.env.PORT) || 4000;
  createApp().listen(port, () => console.log(`API running on http://localhost:${port}`));
}

start().catch((err) => {
  console.error('Startup failed:', err.message);
  process.exit(1);
});
