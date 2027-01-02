import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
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
  const userRef = useRef<AuthSessionUser | null>(null);
  const refreshInFlightRef = useRef<Promise<AuthSessionUser | null> | null>(
    null,
  );

  const commitUser = useCallback((nextUser: AuthSessionUser | null) => {
    userRef.current = nextUser;
    setUser(nextUser);
  }, []);

  const setAuthenticatedUser = useCallback(
    (nextUser: AuthSessionUser | null) => {
      commitUser(nextUser);
      setLoading(false);
    },
    [commitUser],
  );

  const refreshUser = useCallback(async () => {
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }

    const promise = (async () => {
      try {
        const me = await fetchMeNoStore();
        commitUser(me);
        return me;
      } catch (err) {
        const status = (err as ApiError | undefined)?.status;
        if (status === 401 || status === 403) {
          // Session is genuinely expired, invalid, or deactivated
          commitUser(null);
          return null;
        }
        // Temporary network or 5xx error: retry once, and never log out an already-authenticated user
        await new Promise((r) => globalThis.setTimeout(r, 300));
        try {
          const retryMe = await fetchMeNoStore();
          commitUser(retryMe);
          return retryMe;
        } catch (retryErr) {
          const retryStatus = (retryErr as ApiError | undefined)?.status;
          if (retryStatus === 401 || retryStatus === 403) {
            commitUser(null);
            return null;
          }
          return userRef.current;
        }
      } finally {
        setLoading(false);
        refreshInFlightRef.current = null;
      }
    })();

    refreshInFlightRef.current = promise;
    return promise;
  }, [commitUser]);

  const verifySessionAfterLogin = useCallback(
    async (fallbackUser?: AuthSessionUser): Promise<AuthSessionUser> => {
      if (fallbackUser) {
        commitUser(fallbackUser);
        setLoading(false);
      }

      try {
        const me = await fetchMeNoStore();
        commitUser(me);
        return me;
      } catch (err) {
        const status = (err as ApiError | undefined)?.status;
        if (status === 401 || status === 403) {
          commitUser(null);
          throw new Error(
            'Sign in succeeded, but your browser did not keep the session cookie. Please allow cookies and try again.',
          );
        }
        await new Promise((r) => globalThis.setTimeout(r, 250));
        try {
          const retryMe = await fetchMeNoStore();
          commitUser(retryMe);
          return retryMe;
        } catch (retryErr) {
          const retryStatus = (retryErr as ApiError | undefined)?.status;
          if (retryStatus === 401 || retryStatus === 403) {
            commitUser(null);
            throw new Error(
              'Sign in succeeded, but your browser did not keep the session cookie. Please allow cookies and try again.',
            );
          }
          if (fallbackUser) {
            commitUser(fallbackUser);
            return fallbackUser;
          }
          throw retryErr;
        }
      }
    },
    [commitUser],
  );

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      commitUser(null);
    }
  }, [commitUser]);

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
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
