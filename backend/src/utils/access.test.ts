import assert from 'node:assert/strict';
import test from 'node:test';
import { Request, Response } from 'express';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { isAdmin } from './access';
import customerRoutes from '../routes/customer.routes';
import policyRoutes from '../routes/policy.routes';
import notificationRoutes from '../routes/notification.routes';
import deviceTokenRoutes from '../routes/deviceToken.routes';

test('ADMIN is identified as an administrator', () => {
  assert.equal(isAdmin({ userRole: 'ADMIN' } as any), true);
});

test('CLIENT is a regular application user, not an administrator', () => {
  assert.equal(isAdmin({ userRole: 'CLIENT' } as any), false);
});

test('requireAdmin allows admins and rejects clients', () => {
  let adminNextCalled = false;
  requireAdmin({ userRole: 'ADMIN' } as unknown as Request, {} as Response, () => { adminNextCalled = true; });
  assert.equal(adminNextCalled, true);

  let statusCode = 0;
  let responseBody: unknown;
  const response = {
    status(code: number) { statusCode = code; return this; },
    json(body: unknown) { responseBody = body; return this; },
  } as Response;
  requireAdmin({ userRole: 'CLIENT' } as unknown as Request, response, () => assert.fail('client must not pass admin guard'));
  assert.equal(statusCode, 403);
  assert.deepEqual(responseBody, { message: 'Admin access required' });
});

test('customer, policy, and device-token operations do not add admin-only role guards', () => {
  for (const router of [customerRoutes, policyRoutes, deviceTokenRoutes] as any[]) {
    assert.equal(router.stack.some((layer: any) => layer.handle === requireAuth), true);
    const routeLayers = router.stack.filter((layer: any) => layer.route);
    assert.ok(routeLayers.length > 0);
    for (const layer of routeLayers) {
      assert.equal(layer.route.stack.some((handler: any) => handler.handle === requireAdmin), false);
    }
  }
});

test('notifications require authentication and only the test-push route requires admin access', () => {
  assert.equal(notificationRoutes.stack.some((layer: any) => layer.handle === requireAuth), true);
  const routes = notificationRoutes.stack.filter((layer: any) => layer.route);
  const testPush = routes.find((layer: any) => layer.route.path === '/test-push' && layer.route.methods.post);
  const testPushRoute = testPush?.route;
  assert.ok(testPushRoute);
  assert.equal(testPushRoute.stack.some((handler: any) => handler.handle === requireAdmin), true);

  for (const layer of routes.filter((route: any) => route !== testPush)) {
    assert.equal(layer.route?.stack.some((handler: any) => handler.handle === requireAdmin), false);
  }
});

test('admin guard denies CLIENT and allows ADMIN for protected operations', () => {
  const invoke = (role: 'ADMIN' | 'CLIENT') => {
    let statusCode = 0;
    let nextCalled = false;
    const response = {
      status(code: number) { statusCode = code; return this; },
      json() { return this; },
    } as Response;
    requireAdmin({ userRole: role } as unknown as Request, response, () => { nextCalled = true; });
    return { statusCode, nextCalled };
  };
  assert.deepEqual(invoke('CLIENT'), { statusCode: 403, nextCalled: false });
  assert.deepEqual(invoke('ADMIN'), { statusCode: 0, nextCalled: true });
});
