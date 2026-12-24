import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  LogOut,
  Menu,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
import { LogoutConfirmModal } from '../components/LogoutConfirmModal';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { apiFetch } from '../services/apiClient';
import { cn } from '../utils/cn';

export interface DashboardNavItem {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

interface DashboardLayoutProps {
  title: string;
  navItems: DashboardNavItem[];
  children: React.ReactNode;
}

export function DashboardLayout({
  title,
  navItems,
  children,
}: DashboardLayoutProps) {
  const { user, logout } = useAuth();
  const { notifications, unreadCount } = useNotifications();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const [pendingCancellations, setPendingCancellations] = useState(0);

  const latestNotifId = notifications[0]?.id;
  useEffect(() => {
    if (user?.role !== 'ADMIN') return;
    let active = true;
    const loadCount = async () => {
      try {
        const [approvalsRes, cancelRes] = await Promise.all([
          apiFetch<{ success: boolean; pendingCount: number }>(
            '/api/admin/ops/payment-approvals/count',
          ),
          apiFetch<{ success: boolean; pendingCount: number }>(
            '/api/admin/ops/cancellation-requests/count',
          ),
        ]);
        if (active && approvalsRes.success) {
          setPendingApprovals(approvalsRes.pendingCount);
        }
        if (active && cancelRes.success) {
          setPendingCancellations(cancelRes.pendingCount);
        }
      } catch {
        // ignore
      }
    };
    void loadCount();
    const timer = window.setInterval(() => {
      void loadCount();
    }, 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user?.role, latestNotifId]);

  // Prevent background scroll when mobile drawer is open
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileMenuOpen]);

  const handleConfirmLogout = async () => {
    setLoggingOut(true);
    const loginPath =
      user?.role === 'ADMIN' ? '/admin/login' : '/student/login';
    try {
      await logout();
      navigate(loginPath, { replace: true });
    } finally {
      setLoggingOut(false);
      setLogoutModalOpen(false);
    }
  };

  const renderNavLinks = (onSelect?: () => void) => (
    <nav
      aria-label="Dashboard navigation"
      className="flex-1 space-y-1 overflow-y-auto px-3 py-4 [scrollbar-color:#CBD5E1_transparent] [scrollbar-width:thin]"
    >
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onSelect}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-150',
                isActive
                  ? 'bg-[#E4EDFA]/80 font-semibold text-[#477BC4]'
                  : 'text-[#64748B] hover:bg-[#F4F8FF] hover:text-[#29384C]',
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
            <span className="flex-1">{item.label}</span>
            {item.to === '/admin/payment-approvals' && pendingApprovals > 0 ? (
              <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E]">
                {pendingApprovals}
              </span>
            ) : null}
            {item.to === '/admin/cancellation-requests' &&
            pendingCancellations > 0 ? (
              <span className="rounded-full bg-[#FEE2E2] px-2 py-0.5 text-[10px] font-bold text-[#B91C1C]">
                {pendingCancellations}
              </span>
            ) : null}
            {(item.to === '/student/notifications' ||
              item.to === '/admin/notifications') ? (
              <AnimatePresence mode="popLayout">
                {unreadCount > 0 ? (
                  <motion.span
                    key={unreadCount}
                    initial={
                      prefersReducedMotion
                        ? { opacity: 1 }
                        : { opacity: 0, scale: 0.75 }
                    }
                    animate={{ opacity: 1, scale: 1 }}
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, scale: 0.75 }
                    }
                    transition={{ duration: 0.18 }}
                    className="tabular-nums-jakarta inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#477BC4] px-1.5 py-0.5 text-[10px] font-bold text-white"
                  >
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </motion.span>
                ) : null}
              </AnimatePresence>
            ) : null}
          </NavLink>
        );
      })}
    </nav>
  );

  const renderBottomAccountAndLogout = (onLogoutClick: () => void) => {
    const isAdmin = user?.role === 'ADMIN';
    return (
      <div className="shrink-0 border-t border-[#E3EAF2] bg-[#FFFFFF] px-3 pt-3.5 pb-4">
        {/* Logged-in Account Information */}
        <div className="flex items-center gap-3 rounded-xl border border-[#E3EAF2]/80 bg-[#F4F8FF]/55 px-3 py-2.5 transition-colors hover:bg-[#F4F8FF]">
          {user?.photoUrl ? (
            <img
              src={user.photoUrl}
              alt={user.fullName}
              className="h-10 w-10 shrink-0 rounded-full border border-[#E3EAF2] object-cover"
            />
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E3EAF2] bg-[#FFFFFF] text-[#477BC4]">
              {isAdmin ? (
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              ) : (
                <User className="h-5 w-5" aria-hidden="true" />
              )}
            </span>
          )}

          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-[#29384C]">
              {user?.fullName || 'Account'}
            </p>
            {!isAdmin && user?.studentRegId ? (
              <p className="tabular-nums-jakarta truncate text-[11px] font-medium text-[#477BC4]">
                {user.studentRegId}
              </p>
            ) : null}
            <p className="truncate text-[11px] text-[#64748B]">
              {isAdmin
                ? user?.isPrimaryAdmin
                  ? 'Primary Administrator'
                  : 'Administrator'
                : 'Student Account'}
            </p>
          </div>
        </div>

        {/* Logout Button directly below Account Info */}
        <button
          type="button"
          onClick={onLogoutClick}
          className="mt-2 flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#DC2626] transition-colors duration-150 hover:bg-[#FEF2F2]"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Logout</span>
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-dvh bg-[#F4F8FF]/65 text-[#29384C]">
      {/* Permanently Fixed Desktop Sidebar (100dvh) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden h-dvh w-64 flex-col border-r border-[#E3EAF2] bg-[#FFFFFF] lg:flex">
        <div className="shrink-0 border-b border-[#E3EAF2] px-5 py-5">
          <BrandLogo showLocation />
        </div>

        {renderNavLinks()}

        {renderBottomAccountAndLogout(() => setLogoutModalOpen(true))}
      </aside>

      {/* Compact Floating Menu Toggle for Mobile & Tablet (No Top Navigation Bar) */}
      <button
        type="button"
        onClick={() => setMobileMenuOpen(true)}
        aria-label="Open sidebar menu"
        className="fixed top-4 left-4 z-30 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] text-[#29384C] shadow-sm transition-colors hover:bg-[#F4F8FF] lg:hidden"
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </button>

      {/* Mobile & Tablet Sliding Drawer */}
      <AnimatePresence>
        {mobileMenuOpen ? (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-[#29384C]/30 backdrop-blur-[2px]"
            />

            <motion.aside
              initial={prefersReducedMotion ? { x: 0 } : { x: '-100%' }}
              animate={{ x: 0 }}
              exit={prefersReducedMotion ? { x: 0 } : { x: '-100%' }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: 'tween', duration: 0.24, ease: [0.22, 1, 0.36, 1] }
              }
              className="relative z-10 flex h-dvh w-[78vw] max-w-[300px] flex-col border-r border-[#E3EAF2] bg-[#FFFFFF] shadow-2xl"
            >
              <div className="flex shrink-0 items-center justify-between border-b border-[#E3EAF2] px-4 py-4">
                <BrandLogo showLocation />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close sidebar menu"
                  className="cursor-pointer rounded-xl p-1.5 text-[#64748B] hover:bg-[#F4F8FF] hover:text-[#29384C]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              {renderNavLinks(() => setMobileMenuOpen(false))}

              {renderBottomAccountAndLogout(() => {
                setMobileMenuOpen(false);
                setLogoutModalOpen(true);
              })}
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Independent Main Content Area */}
      <div className="min-h-dvh lg:pl-64">
        <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-8 sm:px-6 sm:pt-7 lg:px-8 lg:pt-8">
          <div className="mb-6 flex items-center justify-between gap-3 pl-12 lg:pl-0">
            <h1 className="text-xl font-bold tracking-tight text-[#29384C] sm:text-2xl">
              {title}
            </h1>
          </div>
          {children}
        </main>
      </div>

      <LogoutConfirmModal
        open={logoutModalOpen}
        onCancel={() => setLogoutModalOpen(false)}
        onConfirm={handleConfirmLogout}
        loading={loggingOut}
      />
    </div>
  );
}
