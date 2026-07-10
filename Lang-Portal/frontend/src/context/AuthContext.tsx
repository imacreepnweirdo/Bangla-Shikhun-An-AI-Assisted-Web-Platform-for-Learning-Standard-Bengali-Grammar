import {
  createContext, useContext, useEffect, useState, ReactNode, useCallback,
} from 'react';
import axios from 'axios';
import apiClient, { setAccessToken, setAuthFailureHandler } from '@/lib/apiClient';

// ── Types ────────────────────────────────────────────────────────────────────
export type UserRole = 'user' | 'admin';
export type UserGoal = 'student' | 'job' | 'general';

export interface TrackMeta {
  id: number;
  key: string;
  name?: string;
  nameEn?: string;
  minLevel?: number;
  maxLevel?: number;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  goal?: UserGoal;
  klass?: string;          // শ্রেণি (only for goal === 'student')
  trackId?: number;
  trackKey?: string;
  trackName?: string;
  trackNameEn?: string;
  trackMinLevel?: number;
  trackMaxLevel?: number;
  track?: TrackMeta | null;
  joinedAt: string;
  lastActive: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  goal: UserGoal;
  klass?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  loading: boolean;
  register: (input: RegisterInput) => Promise<AuthUser>;
  login: (email: string, password: string) => Promise<AuthUser>;
  adminLogin: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function extractErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: string } | undefined;
    if (data?.error) return data.error;
  }
  return fallback;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const applySession = useCallback((u: AuthUser, token: string) => {
    setAccessToken(token);
    setUser(u);
  }, []);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  // On mount, try to silently exchange the httpOnly refresh-token cookie
  // (if any) for a fresh access token — this is what makes a session
  // survive a page reload without ever touching localStorage.
  useEffect(() => {
    setAuthFailureHandler(() => clearSession());

    let cancelled = false;
    (async () => {
      try {
        const resp = await axios.post('/api/auth/refresh', {}, { withCredentials: true });
        if (!cancelled) applySession(resp.data.user, resp.data.access_token);
      } catch {
        if (!cancelled) clearSession();
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      setAuthFailureHandler(null);
    };
  }, [applySession, clearSession]);

  const register = useCallback(async (input: RegisterInput): Promise<AuthUser> => {
    try {
      const resp = await apiClient.post('/api/auth/register', input);
      applySession(resp.data.user, resp.data.access_token);
      return resp.data.user;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'নিবন্ধন ব্যর্থ হয়েছে।'));
    }
  }, [applySession]);

  const login = useCallback(async (email: string, password: string): Promise<AuthUser> => {
    try {
      const resp = await apiClient.post('/api/auth/login', { email, password });
      applySession(resp.data.user, resp.data.access_token);
      return resp.data.user;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'লগইন ব্যর্থ হয়েছে।'));
    }
  }, [applySession]);

  const adminLogin = useCallback(async (email: string, password: string): Promise<AuthUser> => {
    try {
      const resp = await apiClient.post('/api/auth/admin-login', { email, password });
      applySession(resp.data.user, resp.data.access_token);
      return resp.data.user;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'লগইন ব্যর্থ হয়েছে।'));
    }
  }, [applySession]);

  const logout = useCallback(async () => {
    try {
      await apiClient.post('/api/auth/logout');
    } catch {
      /* best-effort — clear local session regardless */
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value: AuthContextValue = {
    user,
    isAuthenticated: !!user,
    isAdmin: user?.role === 'admin',
    loading,
    register,
    login,
    adminLogin,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// ── Hook ─────────────────────────────────────────────────────────────────────
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
