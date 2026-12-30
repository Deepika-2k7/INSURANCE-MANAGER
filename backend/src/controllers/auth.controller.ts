import { RequestHandler } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { User } from '../models/User';
import { AppError } from '../utils/AppError';
import { AuthedRequest } from '../middleware/auth';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1, 'Password is required'),
});

function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, process.env.JWT_SECRET as string, {
    expiresIn: (process.env.JWT_EXPIRES_IN || '7d') as jwt.SignOptions['expiresIn'],
  });
}

export const login: RequestHandler = async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');

  // Same message for unknown email and wrong password, to avoid account enumeration
  const valid = user && user.isActive && (await bcrypt.compare(password, user.passwordHash));
  if (!user || !valid) throw new AppError(401, 'Invalid email or password');

  res.json({
    token: signToken(user.id),
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  });
};

export const me: RequestHandler = async (req, res) => {
  const user = await User.findById((req as AuthedRequest).userId);
  if (!user) throw new AppError(404, 'User not found');
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
};

// JWTs are stateless; the mobile app deletes its stored token. Endpoint kept for a clear API contract.
export const logout: RequestHandler = (_req, res) => {
  res.json({ message: 'Logged out' });
};
