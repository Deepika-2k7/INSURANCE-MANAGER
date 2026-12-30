import { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { User } from '../models/User';

export interface AuthedRequest extends Express.Request {
  userId?: string;
  userRole?: 'ADMIN' | 'CLIENT';
}

export const requireAuth: RequestHandler = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ message: 'Not authenticated' });
    return;
  }
  try {
    const payload = jwt.verify(header.slice(7), process.env.JWT_SECRET as string) as { sub: string };
    const user = await User.findById(payload.sub);
    if (!user || !user.isActive) {
      res.status(401).json({ message: 'Not authorized' });
      return;
    }
    (req as AuthedRequest).userId = payload.sub;
    (req as AuthedRequest).userRole = user.role;
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired token' });
  }
};

export const requireAdmin: RequestHandler = (req, res, next) => {
  if ((req as AuthedRequest).userRole !== 'ADMIN') {
    res.status(403).json({ message: 'Admin access required' });
    return;
  }
  next();
};
