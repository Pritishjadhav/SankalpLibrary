import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { apiFetch } from '../services/apiClient';

export interface AuthSessionUser {
  id: string;
  studentRegId: string | null;
  fullName: string;
  email: string;
  role: 'STUDENT' | 'ADMIN';
  isPrimaryAdmin?: boolean;
  mustChangePassword?: boolean;
  createdAt: string;
  photoUrl: string | null;
  profileSummary: {
    completionPercentage: number;
    isComplete: boolean;
    preparingFor: string;
    highestEducation: string;
    mobileNumber: string;
    updatedAt: string;
  } | null;
}

interface AuthContextValue {
  user: AuthSessionUser | null;
  loading: boolean;
  refreshUser: () => Promise<AuthSessionUser | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiFetch<{ success: boolean; user: AuthSessionUser }>(
        '/api/auth/me',
      );
      setUser(res.user);
      return res.user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
