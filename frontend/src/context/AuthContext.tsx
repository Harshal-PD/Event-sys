import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { readStoredAuth } from '../api/client';
import { AUTH_STORAGE_KEY, USER_ROLES, type AuthResponseDto } from '../types/api';
import { AuthContext, type AuthContextValue } from './authContextValue';

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [session, setSessionState] = useState<AuthResponseDto | null>(() => readStoredAuth());

  const setSession = useCallback((nextSession: AuthResponseDto) => {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(nextSession));
    setSessionState(nextSession);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setSessionState(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      token: session?.token ?? null,
      isAuthenticated: Boolean(session?.token && session?.user),
      isAdmin: session?.user.role === USER_ROLES.ADMIN,
      setSession,
      logout,
    }),
    [session, setSession, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
