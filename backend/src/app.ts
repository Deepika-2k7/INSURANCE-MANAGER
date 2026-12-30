import express from 'express';
import cors from 'cors';
import authRoutes from './routes/auth.routes';
import customerRoutes from './routes/customer.routes';
import policyRoutes from './routes/policy.routes';
import notificationRoutes from './routes/notification.routes';
import deviceTokenRoutes from './routes/deviceToken.routes';
import { errorHandler, notFound } from './middleware/errorHandler';

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/customers', customerRoutes);
  app.use('/api/policies', policyRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/device-tokens', deviceTokenRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
