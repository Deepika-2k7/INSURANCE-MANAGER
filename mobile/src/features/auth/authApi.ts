import { api } from '@/lib/api';
import { clearAccessToken, saveAccessToken } from '@/lib/secureTokenStorage';
import { AuthUser, CurrentUserResponse, LoginResponse, UserRole } from './types';

function isRole(value: unknown): value is UserRole {
  return value === 'ADMIN' || value === 'CLIENT';
}

function validateUser(user: AuthUser): AuthUser {
  if (!user?.id || !user.name || !user.email || !isRole(user.role)) {
    throw new Error('The server returned an invalid account profile.');
  }
  return user;
}

export async function getCurrentUser(): Promise<AuthUser> {
  const { data } = await api.get<CurrentUserResponse>('/auth/me');
  return validateUser(data.user);
}

export async function loginWithCredentials(email: string, password: string): Promise<AuthUser> {
  const { data } = await api.post<LoginResponse>('/auth/login', { email, password });
  if (!data.token) throw new Error('The server did not return an access token.');
  await saveAccessToken(data.token);
  try {
    return await getCurrentUser();
  } catch (error) {
    await clearAccessToken();
    throw error;
  }
}

export async function logoutFromServer(): Promise<void> {
  try {
    await api.post('/auth/logout');
  } catch {
    // Local logout must still complete if the backend is unavailable.
  } finally {
    await clearAccessToken();
  }
}
