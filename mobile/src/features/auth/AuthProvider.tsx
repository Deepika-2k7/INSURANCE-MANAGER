import React, { createContext, PropsWithChildren, useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { clearAccessToken, getAccessToken } from '@/lib/secureTokenStorage';
import { setUnauthorizedHandler } from '@/lib/api';
import { getCurrentUser, loginWithCredentials, logoutFromServer } from './authApi';
import { AuthUser } from './types';

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => setUnauthorizedHandler(() => {
    setUser(null);
    void clearAccessToken().catch(() => undefined);
  }), []);

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      try {
        const token = await getAccessToken();
        if (!token) return;
        const currentUser = await getCurrentUser();
        if (active) setUser(currentUser);
      } catch (error) {
        // A bad or expired token should be discarded, but a temporary network or
        // server error must not erase the securely stored session token.
        const shouldClearToken = !axios.isAxiosError(error) || error.response?.status === 401;
        if (shouldClearToken) await clearAccessToken();
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void restoreSession();
    return () => { active = false; };
  }, []);

  async function login(email: string, password: string) {
    const authenticatedUser = await loginWithCredentials(email, password);
    setUser(authenticatedUser);
  }

  async function logout() {
    try {
      await logoutFromServer();
    } finally {
      setUser(null);
      await clearAccessToken();
    }
  }

  const value = useMemo(() => ({ user, isLoading, login, logout }), [user, isLoading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
