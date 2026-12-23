import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
import { ADMIN_NAV_ITEMS } from './AdminDashboardPage';

interface AdminAccountRow {
  id: string;
  fullName: string;
  email: string;
  role: 'ADMIN';
  isPrimaryAdmin: boolean;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

const CONFIRM_PHRASE = 'REMOVE ADMIN';

export default function AdminManagementPage() {
  const { user } = useAuth();
  const prefersReducedMotion = useReducedMotion();
  const isPrimaryAdmin = Boolean(user?.isPrimaryAdmin);

  const [search, setSearch] = useState('');
  const [admins, setAdmins] = useState<AdminAccountRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bannerSuccess, setBannerSuccess] = useState('');

  // Add Admin Modal state
  const [addOpen, setAddOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [addError, setAddError] = useState('');
  const [adding, setAdding] = useState(false);

  // Remove Admin Modal state
  const [removeTarget, setRemoveTarget] = useState<AdminAccountRow | null>(
    null,
  );
  const [confirmInput, setConfirmInput] = useState('');
  const [removeError, setRemoveError] = useState('');
  const [removing, setRemoving] = useState(false);

  const fetchAdmins = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      const res = await apiFetch<{
        success: boolean;
        admins: AdminAccountRow[];
      }>(`/api/admin/admins?${params.toString()}`);
      setAdmins(res.admins);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load administrator accounts.',
      );
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchAdmins();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [fetchAdmins]);

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adding) return;
    setAddError('');
    setBannerSuccess('');

    const trimmed = newEmail.trim().toLowerCase();
    if (!trimmed) {
      setAddError('Please enter an email address.');
      return;
    }

    setAdding(true);
    try {
      const res = await apiFetch<{
        success: boolean;
        message: string;
        admin: AdminAccountRow;
      }>('/api/admin/admins', {
        method: 'POST',
        body: JSON.stringify({ email: trimmed }),
      });
      setAddOpen(false);
      setNewEmail('');
      setBannerSuccess(res.message);
      await fetchAdmins();
    } catch (err) {
      setAddError(
        err instanceof Error
          ? err.message
          : 'Unable to create administrator account.',
      );
    } finally {
      setAdding(false);
    }
  };

  const handleRemoveAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!removeTarget || removing) return;
    setRemoveError('');
    setBannerSuccess('');

    if (confirmInput.trim() !== CONFIRM_PHRASE) {
      setRemoveError(`Please type "${CONFIRM_PHRASE}" to confirm.`);
      return;
    }

    setRemoving(true);
    try {
      const res = await apiFetch<{ success: boolean; message: string }>(
        `/api/admin/admins/${removeTarget.id}`,
        { method: 'DELETE' },
      );
      setRemoveTarget(null);
      setConfirmInput('');
      setBannerSuccess(res.message);
      await fetchAdmins();
    } catch (err) {
      setRemoveError(
        err instanceof Error
          ? err.message
          : 'Unable to remove administrator account.',
      );
    } finally {
      setRemoving(false);
    }
  };

  return (
    <DashboardLayout title="Admin Management" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-5">
        {/* Top Search & "+ Add Admin" Bar */}
        <div className="flex flex-col justify-between gap-3 rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="relative w-full sm:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search administrators by name or email..."
              aria-label="Search administrators"
              className="min-h-10 w-full rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] py-2 pr-3.5 pl-10 text-sm text-[#29384C] placeholder:text-[#64748B]/75 focus:border-[#477BC4] focus:outline-none focus:ring-2 focus:ring-[#E4EDFA]"
            />
          </div>

          {isPrimaryAdmin ? (
            <button
              type="button"
              onClick={() => {
                setAddError('');
                setNewEmail('');
                setAddOpen(true);
              }}
              className="inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-4 py-2 text-sm font-semibold text-[#FFFFFF] shadow-[0_6px_16px_rgba(71,123,196,0.2)] transition-colors hover:bg-[#3666AB]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>+ Add Admin</span>
            </button>
          ) : (
            <span className="text-xs text-[#64748B]">
              Only the Primary Administrator can add or remove administrators.
            </span>
          )}
        </div>

        {bannerSuccess ? (
          <div
            role="status"
            className="flex items-start gap-3 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-4 text-sm text-[#065F46]"
          >
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#059669]" />
            <span>{bannerSuccess}</span>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {/* Admin Management Table */}
        <div className="overflow-hidden rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF]">
          {loading ? (
            <div className="space-y-3 p-6">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-12 animate-pulse rounded-xl bg-[#F4F8FF]"
                />
              ))}
            </div>
          ) : admins.length === 0 ? (
            <div className="py-14 text-center">
              <p className="text-sm font-medium text-[#29384C]">
                No administrator accounts match your search
              </p>
            </div>
          ) : (
            <>
              {/* Desktop 6-Column Table */}
              <div className="hidden md:block">
                <table className="w-full table-auto border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E3EAF2] bg-[#F4F8FF]/85 text-xs font-semibold text-[#29384C]">
                      <th className="py-3.5 pr-3 pl-5">Admin Name</th>
                      <th className="px-3 py-3.5">Email Address</th>
                      <th className="px-3 py-3.5">Role</th>
                      <th className="px-3 py-3.5">Status</th>
                      <th className="px-3 py-3.5">Added Date</th>
                      <th className="py-3.5 pr-5 pl-3 text-right">Delete</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3EAF2]">
                    {admins.map((admin) => {
                      const canDelete =
                        isPrimaryAdmin &&
                        !admin.isPrimaryAdmin &&
                        admin.isActive &&
                        admin.id !== user?.id;

                      return (
                        <tr
                          key={admin.id}
                          className="transition-colors hover:bg-[#F4F8FF]/45"
                        >
                          <td className="py-3.5 pr-3 pl-5 font-semibold text-[#29384C]">
                            <div className="flex items-center gap-2.5">
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E4EDFA] text-[#477BC4]">
                                <Shield className="h-4 w-4" aria-hidden="true" />
                              </span>
                              <span>{admin.fullName}</span>
                            </div>
                          </td>
                          <td className="px-3 py-3.5 text-xs text-[#64748B]">
                            {admin.email}
                          </td>
                          <td className="px-3 py-3.5 text-xs font-medium text-[#29384C]">
                            {admin.isPrimaryAdmin
                              ? 'Primary Administrator'
                              : 'Administrator'}
                          </td>
                          <td className="px-3 py-3.5">
                            <span
                              className={
                                admin.isActive
                                  ? 'inline-flex items-center rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-xs font-semibold text-[#059669]'
                                  : 'inline-flex items-center rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-xs font-semibold text-[#B45309]'
                              }
                            >
                              {admin.isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="tabular-nums-jakarta px-3 py-3.5 text-xs text-[#64748B] whitespace-nowrap">
                            {new Date(admin.createdAt).toLocaleDateString(
                              'en-IN',
                            )}
                          </td>
                          <td className="py-3.5 pr-5 pl-3 text-right whitespace-nowrap">
                            {canDelete ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setRemoveError('');
                                  setConfirmInput('');
                                  setRemoveTarget(admin);
                                }}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#DC2626] transition-colors hover:bg-[#FEF2F2]"
                              >
                                <Trash2
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>Delete</span>
                              </button>
                            ) : (
                              <span className="text-xs text-[#64748B]/70">
                                {admin.isPrimaryAdmin ? 'Protected' : '—'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Compact Cards */}
              <div className="divide-y divide-[#E3EAF2] md:hidden">
                {admins.map((admin) => {
                  const canDelete =
                    isPrimaryAdmin &&
                    !admin.isPrimaryAdmin &&
                    admin.isActive &&
                    admin.id !== user?.id;

                  return (
                    <div key={admin.id} className="space-y-2.5 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-[#29384C]">
                            {admin.fullName}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {admin.email}
                          </p>
                        </div>
                        <span
                          className={
                            admin.isActive
                              ? 'shrink-0 rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#059669]'
                              : 'shrink-0 rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-semibold text-[#B45309]'
                          }
                        >
                          {admin.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs text-[#64748B]">
                        <span className="font-medium text-[#29384C]">
                          {admin.isPrimaryAdmin
                            ? 'Primary Administrator'
                            : 'Administrator'}
                        </span>
                        <span className="tabular-nums-jakarta">
                          {new Date(admin.createdAt).toLocaleDateString(
                            'en-IN',
                          )}
                        </span>
                      </div>

                      {canDelete ? (
                        <button
                          type="button"
                          onClick={() => {
                            setRemoveError('');
                            setConfirmInput('');
                            setRemoveTarget(admin);
                          }}
                          className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add Admin Modal */}
      <AnimatePresence>
        {addOpen ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-admin-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setAddOpen(false)}
              className="fixed inset-0 bg-[#29384C]/30 backdrop-blur-[2px]"
            />

            <motion.div
              initial={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 0, scale: 0.96, y: 8 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.96, y: 8 }
              }
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full max-w-md rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6 shadow-[0_20px_50px_rgba(41,56,76,0.16)]"
            >
              <div className="flex items-center justify-between gap-3">
                <h2
                  id="add-admin-title"
                  className="text-lg font-bold text-[#29384C]"
                >
                  Add New Administrator
                </h2>
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  aria-label="Close modal"
                  className="cursor-pointer rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F8FF]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                Enter the new administrator&apos;s email address. For local
                testing, the initial password matches the email address and is
                hashed with Argon2id.
              </p>

              <form onSubmit={handleAddAdmin} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="add-admin-email"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    Email Address <span className="text-[#477BC4]">*</span>
                  </label>
                  <input
                    id="add-admin-email"
                    type="email"
                    required
                    autoFocus
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="admin@example.com"
                    className="mt-1.5 block min-h-11 w-full rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-4 py-2.5 text-sm text-[#29384C] focus:border-[#477BC4] focus:outline-none focus:ring-3 focus:ring-[#E4EDFA]"
                  />
                </div>

                {addError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{addError}</span>
                  </div>
                ) : null}

                <div className="flex items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setAddOpen(false)}
                    disabled={adding}
                    className="min-h-10 cursor-pointer rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#29384C] hover:bg-[#F4F8FF]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={adding}
                    className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#477BC4] px-5 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#3666AB] disabled:opacity-70"
                  >
                    {adding ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Adding...</span>
                      </>
                    ) : (
                      <span>Add Admin</span>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Remove Administrator Confirmation Modal */}
      <AnimatePresence>
        {removeTarget ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="remove-admin-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setRemoveTarget(null)}
              className="fixed inset-0 bg-[#29384C]/35 backdrop-blur-[2px]"
            />

            <motion.div
              initial={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 0, scale: 0.96, y: 8 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.96, y: 8 }
              }
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full max-w-md rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6 shadow-[0_20px_50px_rgba(41,56,76,0.16)]"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEE2E2] text-[#DC2626]">
                  <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                </span>
                <button
                  type="button"
                  onClick={() => setRemoveTarget(null)}
                  aria-label="Close modal"
                  className="cursor-pointer rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F8FF]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <h2
                id="remove-admin-title"
                className="mt-4 text-lg font-bold text-[#29384C]"
              >
                Are you sure you want to remove this administrator?
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                Removing{' '}
                <span className="font-semibold text-[#29384C]">
                  {removeTarget.email}
                </span>{' '}
                immediately revokes administrator access and invalidates all
                active sessions while preserving historical audit logs.
              </p>

              <form onSubmit={handleRemoveAdmin} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="remove-confirm-phrase"
                    className="block text-xs font-medium text-[#29384C]"
                  >
                    Type{' '}
                    <span className="rounded bg-[#F4F8FF] px-1.5 py-0.5 font-mono font-semibold text-[#DC2626]">
                      {CONFIRM_PHRASE}
                    </span>{' '}
                    to confirm:
                  </label>
                  <input
                    id="remove-confirm-phrase"
                    type="text"
                    required
                    value={confirmInput}
                    onChange={(e) => setConfirmInput(e.target.value)}
                    placeholder={CONFIRM_PHRASE}
                    className="mt-1.5 block min-h-10 w-full rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#29384C] focus:border-[#DC2626] focus:outline-none focus:ring-2 focus:ring-[#FEE2E2]"
                  />
                </div>

                {removeError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{removeError}</span>
                  </div>
                ) : null}

                <div className="flex items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setRemoveTarget(null)}
                    disabled={removing}
                    className="min-h-10 cursor-pointer rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#29384C] hover:bg-[#F4F8FF]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      removing || confirmInput.trim() !== CONFIRM_PHRASE
                    }
                    className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#DC2626] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {removing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Removing...</span>
                      </>
                    ) : (
                      <span>Remove Administrator</span>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </DashboardLayout>
  );
}
