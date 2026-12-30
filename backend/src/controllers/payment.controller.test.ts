import assert from 'node:assert/strict';
import test from 'node:test';
import { Response } from 'express';
import { errorHandler } from '../middleware/errorHandler';
import { isDuplicatePayment, paymentInput } from './payment.controller';

test('payment validation requires a positive finite amount', () => {
  assert.equal(paymentInput.safeParse({ amount: 10 }).success, true);
  assert.equal(paymentInput.safeParse({ amount: 0 }).success, false);
  assert.equal(paymentInput.safeParse({ amount: -10 }).success, false);
  assert.equal(paymentInput.safeParse({ amount: Number.NaN }).success, false);
});

test('payment validation rejects invalid dates and oversized optional fields', () => {
  assert.equal(paymentInput.safeParse({ amount: 10, dueDate: 'not-a-date' }).success, false);
  assert.equal(paymentInput.safeParse({ amount: 10, dueDate: '2026-02-30' }).success, false);
  assert.equal(paymentInput.safeParse({ amount: 10, dueDate: true }).success, false);
  assert.equal(paymentInput.safeParse({ amount: 10, method: 'x'.repeat(61) }).success, false);
});

test('duplicate payment detection compares installment day and amount', () => {
  const existing = [{ dueDate: new Date('2026-01-01T00:00:00.000Z'), amount: 50 }];
  assert.equal(isDuplicatePayment(existing, new Date('2026-01-01T18:30:00.000Z'), 50), true);
  assert.equal(isDuplicatePayment(existing, new Date('2026-01-01T00:00:00.000Z'), 25), false);
  assert.equal(isDuplicatePayment(existing, new Date('2026-02-01T00:00:00.000Z'), 50), false);
});

test('payment duplicate-key errors return HTTP 409', () => {
  let statusCode = 0;
  let body: unknown;
  const response = {
    status(code: number) { statusCode = code; return this; },
    json(value: unknown) { body = value; return this; },
  } as Response;

  errorHandler({ code: 11000, keyPattern: { policyId: 1, dueDate: 1, amount: 1 } }, {} as any, response, (() => undefined) as any);
  assert.equal(statusCode, 409);
  assert.deepEqual(body, { message: 'Duplicate payment for this installment' });
});

test('non-payment duplicate-key errors do not become HTTP 409', () => {
  let statusCode = 0;
  let body: unknown;
  const response = {
    status(code: number) { statusCode = code; return this; },
    json(value: unknown) { body = value; return this; },
  } as Response;

  errorHandler({ code: 11000, keyPattern: { email: 1 } }, {} as any, response, (() => undefined) as any);
  assert.equal(statusCode, 500);
  assert.deepEqual(body, { message: 'Internal server error' });
});
