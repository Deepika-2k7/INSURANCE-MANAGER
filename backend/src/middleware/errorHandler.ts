import { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/AppError';

export const notFound: RequestHandler = (req, res) => {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
};

function isPaymentDuplicate(err: unknown): boolean {
  if (!err || typeof err !== 'object' || !('code' in err) || err.code !== 11000 || !('keyPattern' in err)) {
    return false;
  }
  const keyPattern = err.keyPattern;
  if (!keyPattern || typeof keyPattern !== 'object') return false;
  const keys = Object.keys(keyPattern);
  return keys.length === 3
    && keys.includes('policyId')
    && keys.includes('dueDate')
    && keys.includes('amount');
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({
      message: 'Validation failed',
      errors: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    });
    return;
  }
  if (err instanceof AppError) {
    res.status(err.status).json({ message: err.message });
    return;
  }
  if (isPaymentDuplicate(err)) {
    res.status(409).json({ message: 'Duplicate payment for this installment' });
    return;
  }
  if (err && typeof err === 'object' && 'code' in err && err.code === 11000) {
    // Do not turn user/email/role index errors in unrelated flows such as login into 409s.
    res.status(500).json({ message: 'Internal server error' });
    return;
  }
  console.error(err);
  res.status(500).json({ message: 'Internal server error' });
};
