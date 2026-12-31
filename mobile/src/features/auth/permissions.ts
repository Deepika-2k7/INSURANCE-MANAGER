import { UserRole } from './types';

export function canAccessAdministrativeFeatures(role: UserRole): boolean {
  return role === 'ADMIN';
}

export function canAccessBusinessFeatures(role: UserRole): boolean {
  return role === 'ADMIN' || role === 'CLIENT';
}
