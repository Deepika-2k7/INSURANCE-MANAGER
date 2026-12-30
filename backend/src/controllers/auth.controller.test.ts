import assert from 'node:assert/strict';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User';
import { login } from './auth.controller';

test('login verifies credentials and returns a JWT without writing user accounts', async () => {
  const originalSecret = process.env.JWT_SECRET;
  const userModel = User as any;
  const originalFindOne = userModel.findOne;
  const writeMethods = ['create', 'updateOne', 'findOneAndUpdate', 'deleteOne'];
  const originals = new Map(writeMethods.map((method) => [method, userModel[method]]));
  let writeCalled = false;
  const passwordHash = await bcrypt.hash('test-only-password-123', 4);
  const fakeUser = {
    id: '507f1f77bcf86cd799439011',
    name: 'Test Account',
    email: 'test@example.invalid',
    role: 'CLIENT',
    isActive: true,
    passwordHash,
  };
  let responseBody: any;

  try {
    process.env.JWT_SECRET = 'test-only-jwt-secret-with-more-than-32-characters';
    userModel.findOne = () => ({ select: async () => fakeUser });
    for (const method of writeMethods) userModel[method] = () => { writeCalled = true; };

    await login(
      { body: { email: fakeUser.email, password: 'test-only-password-123' } } as any,
      { json(value: unknown) { responseBody = value; return this; } } as any,
      (() => undefined) as any
    );

    assert.equal(writeCalled, false);
    assert.equal(responseBody.user.id, fakeUser.id);
    assert.equal(responseBody.user.role, 'CLIENT');
    assert.equal((jwt.verify(responseBody.token, process.env.JWT_SECRET) as jwt.JwtPayload).sub, fakeUser.id);
  } finally {
    userModel.findOne = originalFindOne;
    for (const [method, original] of originals) userModel[method] = original;
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  }
});
