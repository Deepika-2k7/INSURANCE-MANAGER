import { AuthedRequest } from '../middleware/auth';

export function isAdmin(req: AuthedRequest): boolean {
  return req.userRole === 'ADMIN';
}

