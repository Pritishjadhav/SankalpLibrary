import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { useAuth } from '../../context/AuthContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
import { ADMIN_NAV_ITEMS } from './AdminDashboardPage';

interface AdminProfileResponse {
  success: boolean;
  admin: {
    id: string;
    fullName: string;
    email: string;
    role: string;
    createdAt: string;
  };
  auditCount: number;
}

export default function AdminProfilePage() {
  const { user: authUser, refreshUser } = useAuth();
  const [data, setData] = useState<AdminProfileResponse | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoMsg, setPhotoMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handlePhotoUpload = async (file?: File) => {
    if (!file || photoBusy) return;
    if (
      !['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(
        file.type,
      )
    ) {
      setErrorMsg('Profile photo must be JPG, JPEG, PNG, or WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Profile photo must be under 5 MB.');
      return;
    }

    setPhotoBusy(true);
    setErrorMsg('');
    setPhotoMsg('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/admin/profile/photo', {
        method: 'POST',
        credentials: 'include',
        body: fd,
      });
      const json = (await res.json()) as {
        success: boolean;
        message?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Upload failed.');
      }
      await refreshUser();
      setPhotoMsg(json.message || 'Profile photograph updated.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to upload photograph.',
      );
    } finally {
      setPhotoBusy(false);
    }
  };

  const handlePhotoRemove = async () => {
    if (photoBusy) return;
    setPhotoBusy(true);
    setErrorMsg('');
    setPhotoMsg('');
    try {
      const res = await apiFetch<{ success: boolean; message: string }>(
        '/api/admin/profile/photo',
        { method: 'DELETE' },
      );
      await refreshUser();
      setPhotoMsg(res.message);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to remove photograph.',
      );
    } finally {
      setPhotoBusy(false);
    }
  };

  useEffect(() => {
    apiFetch<AdminProfileResponse>('/api/admin/profile')
      .then(setData)
      .catch(() => {});
  }, []);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setStatusMsg('');
    setErrorMsg('');

    try {
      const res = await apiFetch<{ success: boolean; message: string }>(
        '/api/admin/change-password',
        {
          method: 'POST',
          body: JSON.stringify({
            currentPassword,
            newPassword,
            confirmPassword,
          }),
        },
      );
      setStatusMsg(res.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await refreshUser();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to update password. Please check all fields.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout title="Admin Profile" navItems={ADMIN_NAV_ITEMS}>
      {authUser?.mustChangePassword && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-[#FDBA74] bg-[#FFF7ED] p-4 text-sm text-[#9A3412]">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#C2410C]" />
          <div>
            <p className="font-semibold text-[#9A3412]">
              Password Change Required
            </p>
            <p className="mt-0.5 text-xs text-[#9A3412]/90">
              You are currently using the initial administrator password. Please
              set a new strong password below before accessing the rest of the
              Admin Dashboard.
            </p>
          </div>
        </div>
      )}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <UserAvatar
                src={authUser?.photoUrl}
                name={data?.admin.fullName || authUser?.fullName}
                isAdmin
                shape="circle"
                sizeClass="h-14 w-14"
                iconClass="h-6 w-6"
              />
              <div>
                <h2 className="text-lg font-bold text-[#29384C]">
                  {data?.admin.fullName || 'Administrator'}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {data?.admin.email || '—'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#477BC4] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#3666AB]">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {authUser?.photoUrl ? 'Change Photo' : 'Upload Photo'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp"
                  className="sr-only"
                  disabled={photoBusy}
                  onChange={(e) => {
                    void handlePhotoUpload(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>

              {authUser?.photoUrl ? (
                <button
                  type="button"
                  disabled={photoBusy}
                  onClick={() => void handlePhotoRemove()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2] disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remove</span>
                </button>
              ) : null}
            </div>
          </div>

          {photoMsg ? (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-3 py-2 text-xs font-medium text-[#15803D]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{photoMsg}</span>
            </div>
          ) : null}

          <dl className="mt-6 space-y-3 border-t border-[#E3EAF2] pt-5 text-sm">
            <div className="flex justify-between">
              <dt className="text-[#64748B]">Role</dt>
              <dd className="font-semibold text-[#29384C]">
                {data?.admin.role || 'ADMIN'}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#64748B]">Document Audit Actions Logged</dt>
              <dd className="tabular-nums-jakarta font-semibold text-[#29384C]">
                {data?.auditCount ?? 0}
              </dd>
            </div>
          </dl>
        </div>

        {/* Change Password Card */}
        <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#29384C]">
                Change Administrator Password
              </h2>
              <p className="mt-1 text-xs text-[#64748B]">
                Use a strong, unique password (min 8 chars with uppercase,
                lowercase, and number) before production deployment.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPasswords((p) => !p)}
              aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
              className="cursor-pointer rounded-lg border border-[#E3EAF2] p-2 text-[#64748B] hover:text-[#29384C]"
            >
              {showPasswords ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>

          <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="admin-current-pw"
                className="block text-xs font-medium text-[#29384C]"
              >
                Current Password
              </label>
              <input
                id="admin-current-pw"
                type={showPasswords ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1 block min-h-10 w-full rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#29384C] focus:border-[#477BC4] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="admin-new-pw"
                className="block text-xs font-medium text-[#29384C]"
              >
                New Strong Password
              </label>
              <input
                id="admin-new-pw"
                type={showPasswords ? 'text' : 'password'}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1 block min-h-10 w-full rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#29384C] focus:border-[#477BC4] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="admin-confirm-pw"
                className="block text-xs font-medium text-[#29384C]"
              >
                Confirm New Password
              </label>
              <input
                id="admin-confirm-pw"
                type={showPasswords ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1 block min-h-10 w-full rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#29384C] focus:border-[#477BC4] focus:outline-none"
              />
            </div>

            {statusMsg ? (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs text-[#065F46]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{statusMsg}</span>
              </div>
            ) : null}

            {errorMsg ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#477BC4] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#3666AB] disabled:opacity-70"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Updating...</span>
                </>
              ) : (
                <>
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Update Password</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
