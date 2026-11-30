import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, setCsrfToken } from '../lib/api';
import type { SafeUser } from '../lib/types';

interface AuthContextValue {
  user: SafeUser | null;
  loading: boolean;
  refreshAuth: () => Promise<void>;
  setAuthUser: (user: SafeUser | null, csrfToken?: string | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  refreshAuth: async () => {},
  setAuthUser: () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [loading, setLoading] = useState(true);

  const setAuthUser = useCallback((nextUser: SafeUser | null, csrfToken?: string | null) => {
    setUser(nextUser);
    if (csrfToken !== undefined) {
      setCsrfToken(csrfToken);
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const data = await apiFetch<{
        authenticated: boolean;
        user: SafeUser | null;
        csrfToken: string | null;
      }>('/api/auth/me');
      setUser(data.authenticated ? data.user : null);
      setCsrfToken(data.csrfToken || null);
    } catch {
      setUser(null);
      setCsrfToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local state regardless
    } finally {
      setUser(null);
      setCsrfToken(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, refreshAuth, setAuthUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
