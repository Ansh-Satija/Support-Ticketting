'use client';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../lib/api';
const AuthContext = createContext(null);
const STORAGE_KEY = 'support-ticketing-session';
export function AuthProvider({ children }) {
  const [session, setSession] = useState({ user: null, token: null, ready: false });
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
      setSession({ user: saved?.user || null, token: saved?.token || null, ready: true });
    } catch {
      window.localStorage.removeItem(STORAGE_KEY); setSession({ user: null, token: null, ready: true });
    }
  }, []);
  const value = useMemo(() => ({ ...session,
    async login(email, password) {
      const result = await apiRequest('/auth/login', { method: 'POST', body: { email, password } });
      const next = { user: result.user, token: result.token };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); setSession({ ...next, ready: true });
      return result.user;
    },
    logout() { window.localStorage.removeItem(STORAGE_KEY); setSession({ user: null, token: null, ready: true }); },
  }), [session]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}
