import { useEffect, useMemo, useState } from 'react';
import { Bell, Check, CheckCheck, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import {
  formatIstTimestamp,
  getNotificationVisual,
} from '../utils/notificationIcons';
import { ADMIN_NAV_ITEMS } from './admin/AdminDashboardPage';
import { STUDENT_NAV_ITEMS } from './student/StudentDashboardPage';

export default function NotificationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearAllNotifications,
  } = useNotifications();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const navItems = user?.role === 'ADMIN' ? ADMIN_NAV_ITEMS : STUDENT_NAV_ITEMS;

  // Automatically mark visible unread notifications as read after 2.5s on the page
  useEffect(() => {
    if (unreadCount === 0) return;
    const timer = window.setTimeout(() => {
      void markAllAsRead();
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [unreadCount, markAllAsRead]);

  const handleOpenNotification = (id: string, isRead: boolean, linkUrl: string | null) => {
    if (!isRead) void markAsRead(id);
    if (!linkUrl) return;
    const allowedPrefix = user?.role === 'ADMIN' ? '/admin' : '/student';
    if (linkUrl.startsWith(allowedPrefix)) {
      navigate(linkUrl);
    }
  };

  const filtered = useMemo(
    () =>
      filter === 'unread'
        ? notifications.filter((n) => !n.isRead)
        : notifications,
    [notifications, filter],
  );

  return (
    <DashboardLayout title="Notifications" navItems={navItems}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[#E3EAF2] bg-[#FFFFFF] p-4 shadow-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                filter === 'all'
                  ? 'bg-[#477BC4] text-white'
                  : 'border border-[#E3EAF2] bg-white text-[#64748B] hover:bg-[#F4F8FF]'
              }`}
            >
              All Notifications ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                filter === 'unread'
                  ? 'bg-[#477BC4] text-white'
                  : 'border border-[#E3EAF2] bg-white text-[#64748B] hover:bg-[#F4F8FF]'
              }`}
            >
              Unread Notifications ({unreadCount})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={() => void markAllAsRead()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-[#F4F8FF] px-3.5 py-2 text-xs font-semibold text-[#477BC4] hover:bg-[#E4EDFA]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark All as Read
              </button>
            ) : null}

            {notifications.length > 0 ? (
              confirmClear ? (
                <div className="flex items-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-xs">
                  <span className="font-medium text-[#991B1B]">
                    Clear all notifications?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void clearAllNotifications();
                      setConfirmClear(false);
                    }}
                    className="cursor-pointer rounded-lg bg-[#DC2626] px-2.5 py-1 font-semibold text-white"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="cursor-pointer rounded-lg bg-white px-2.5 py-1 font-semibold text-[#64748B]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear All
                </button>
              )
            ) : null}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-12 text-center shadow-xs">
            <Bell className="mx-auto h-10 w-10 text-[#94A3B8]" />
            <p className="mt-3 text-sm font-semibold text-[#29384C]">
              You&apos;re all caught up. No new notifications.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((n) => {
              const { icon: Icon, tone } = getNotificationVisual(n.type);
              return (
                <div
                  key={n.id}
                  className={`flex flex-col justify-between gap-3 rounded-[18px] border p-4 transition-colors sm:flex-row sm:items-center ${
                    !n.isRead
                      ? 'border-[#BFDBFE] bg-[#F4F8FF]/70'
                      : 'border-[#E3EAF2] bg-[#FFFFFF]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenNotification(n.id, n.isRead, n.linkUrl)
                    }
                    className="flex flex-1 cursor-pointer items-start gap-3.5 text-left"
                  >
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}
                    >
                      <Icon className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-[#29384C]">
                          {n.title}
                        </p>
                        {!n.isRead ? (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[#477BC4]" />
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#64748B]">
                        {n.message}
                      </p>
                      <p className="mt-1.5 text-[11px] font-medium text-[#94A3B8]">
                        {formatIstTimestamp(n.createdAt)} IST
                      </p>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                    {!n.isRead ? (
                      <button
                        type="button"
                        onClick={() => void markAsRead(n.id)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E3EAF2] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#477BC4] hover:bg-[#F4F8FF]"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Mark Read
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void deleteNotification(n.id)}
                      aria-label="Delete notification"
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E3EAF2] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#64748B] hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
