import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { apiFetch } from '../services/apiClient';
import { useAuth } from './AuthContext';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  linkUrl: string | null;
  bookingId: string | null;
  paymentId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

interface NotificationContextValue {
  notifications: NotificationItem[];
  unreadCount: number;
  loading: boolean;
  refreshNotifications: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  clearAllNotifications: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | undefined>(
  undefined,
);

export function NotificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const refreshNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{
        success: boolean;
        notifications: NotificationItem[];
        unreadCount: number;
      }>('/api/notifications?limit=50');
      if (res.success) {
        setNotifications(res.notifications);
        setUnreadCount(res.unreadCount);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, [user]);

  const userId = user?.id ?? null;

  useEffect(() => {
    if (!userId) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    void refreshNotifications();

    let sse: EventSource | null = null;
    let sseErrors = 0;
    try {
      sse = new EventSource('/api/notifications/stream', {
        withCredentials: true,
      });

      sse.addEventListener('open', () => {
        sseErrors = 0;
      });

      sse.addEventListener('error', () => {
        sseErrors += 1;
        if (sseErrors >= 2) {
          sse?.close();
          sse = null;
        }
      });

      sse.addEventListener('init', (evt) => {
        try {
          const parsed = JSON.parse((evt as MessageEvent).data) as {
            unreadCount?: number;
          };
          if (typeof parsed.unreadCount === 'number') {
            setUnreadCount(parsed.unreadCount);
          }
        } catch {
          // ignore
        }
      });

      sse.addEventListener('notification', (evt) => {
        try {
          const parsed = JSON.parse((evt as MessageEvent).data) as {
            notification?: NotificationItem;
            unreadCount?: number;
          };
          if (parsed.notification) {
            const incoming = parsed.notification;
            setNotifications((prev) => {
              if (prev.some((n) => n.id === incoming.id)) return prev;
              return [incoming, ...prev].slice(0, 50);
            });
          }
          if (typeof parsed.unreadCount === 'number') {
            setUnreadCount(parsed.unreadCount);
          }
        } catch {
          // ignore
        }
      });

      sse.addEventListener('sync', (evt) => {
        try {
          const parsed = JSON.parse((evt as MessageEvent).data) as {
            unreadCount?: number;
            cleared?: boolean;
            deletedId?: string;
          };
          if (typeof parsed.unreadCount === 'number') {
            setUnreadCount(parsed.unreadCount);
          }
          if (parsed.cleared) {
            setNotifications([]);
          } else if (parsed.deletedId) {
            setNotifications((prev) =>
              prev.filter((n) => n.id !== parsed.deletedId),
            );
          }
        } catch {
          // ignore
        }
      });
    } catch {
      sse = null;
    }

    // Efficient fallback polling every 45 seconds when tab is visible
    const fallbackTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshNotifications();
      }
    }, 45_000);

    return () => {
      window.clearInterval(fallbackTimer);
      sse?.close();
    };
  }, [userId, refreshNotifications]);

  const markAsRead = useCallback(async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) =>
        n.id === id
          ? { ...n, isRead: true, readAt: n.readAt ?? new Date().toISOString() }
          : n,
      ),
    );
    try {
      const res = await apiFetch<{ success: boolean; unreadCount: number }>(
        '/api/notifications/mark-read',
        {
          method: 'POST',
          body: JSON.stringify({ id }),
        },
      );
      if (typeof res.unreadCount === 'number') {
        setUnreadCount(res.unreadCount);
      }
    } catch {
      // ignore
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    const nowIso = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((n) => ({ ...n, isRead: true, readAt: n.readAt ?? nowIso })),
    );
    setUnreadCount(0);
    try {
      await apiFetch('/api/notifications/mark-read', {
        method: 'POST',
        body: JSON.stringify({}),
      });
    } catch {
      // ignore
    }
  }, []);

  const deleteNotification = useCallback(async (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    try {
      const res = await apiFetch<{ success: boolean; unreadCount: number }>(
        `/api/notifications/${id}`,
        { method: 'DELETE' },
      );
      if (typeof res.unreadCount === 'number') {
        setUnreadCount(res.unreadCount);
      }
    } catch {
      // ignore
    }
  }, []);

  const clearAllNotifications = useCallback(async () => {
    setNotifications([]);
    setUnreadCount(0);
    try {
      await apiFetch('/api/notifications/clear-all', { method: 'DELETE' });
    } catch {
      // ignore
    }
  }, []);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        refreshNotifications,
        markAsRead,
        markAllAsRead,
        deleteNotification,
        clearAllNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error(
      'useNotifications must be used within a NotificationProvider',
    );
  }
  return ctx;
}
