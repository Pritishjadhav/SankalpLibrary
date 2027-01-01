import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { type ApiError, apiFetch } from '../services/apiClient';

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
  setAuthenticatedUser: (user: AuthSessionUser | null) => void;
  verifySessionAfterLogin: (
    fallbackUser?: AuthSessionUser,
  ) => Promise<AuthSessionUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchMeNoStore(): Promise<AuthSessionUser> {
  const res = await apiFetch<{ success: boolean; user: AuthSessionUser }>(
    '/api/auth/me',
    { cache: 'no-store' },
  );
  return res.user;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const setAuthenticatedUser = useCallback(
    (nextUser: AuthSessionUser | null) => {
      setUser(nextUser);
      setLoading(false);
    },
    [],
  );

  const refreshUser = useCallback(async () => {
    try {
      const me = await fetchMeNoStore();
      setUser(me);
      return me;
    } catch (err) {
      const status = (err as ApiError | undefined)?.status;
      if (status === undefined || status === 0 || status >= 500) {
        await new Promise((r) => globalThis.setTimeout(r, 250));
        try {
          const retryMe = await fetchMeNoStore();
          setUser(retryMe);
          return retryMe;
        } catch {
          setUser(null);
          return null;
        }
      }
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const verifySessionAfterLogin = useCallback(
    async (fallbackUser?: AuthSessionUser): Promise<AuthSessionUser> => {
      if (fallbackUser) {
        setUser(fallbackUser);
        setLoading(false);
      }

      try {
        const me = await fetchMeNoStore();
        setUser(me);
        return me;
      } catch (err) {
        const status = (err as ApiError | undefined)?.status;
        if (status === 401 || status === 403) {
          setUser(null);
          throw new Error(
            'Sign in succeeded, but your browser did not keep the session cookie. Please allow cookies and try again.',
          );
        }
        // Transient network / 5xx error on /me: retry once
        await new Promise((r) => globalThis.setTimeout(r, 250));
        try {
          const retryMe = await fetchMeNoStore();
          setUser(retryMe);
          return retryMe;
        } catch (retryErr) {
          const retryStatus = (retryErr as ApiError | undefined)?.status;
          if (retryStatus === 401 || retryStatus === 403) {
            setUser(null);
            throw new Error(
              'Sign in succeeded, but your browser did not keep the session cookie. Please allow cookies and try again.',
            );
          }
          if (fallbackUser) {
            setUser(fallbackUser);
            return fallbackUser;
          }
          throw retryErr;
        }
      }
    },
    [],
  );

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
    <AuthContext.Provider
      value={{
        user,
        loading,
        refreshUser,
        setAuthenticatedUser,
        verifySessionAfterLogin,
        logout,
      }}
    >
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
