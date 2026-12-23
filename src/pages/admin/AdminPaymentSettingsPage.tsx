import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  QrCode,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
import { ADMIN_NAV_ITEMS } from './AdminDashboardPage';

interface SettingsState {
  recipientName: string;
  upiId: string;
  instructions: string;
  supportContact: string;
  checkoutHoldMinutes: number;
  maxAdvanceBookingDays: number;
  globalDepositPaise: number;
  depositRefundable: boolean;
  cancellationPolicy: string;
  depositPolicy: string;
  qrImageUrl: string | null;
}

export default function AdminPaymentSettingsPage() {
  const [form, setForm] = useState<SettingsState>({
    recipientName: 'Sankalp Library',
    upiId: '',
    instructions: '',
    supportContact: '+91 7755999944',
    checkoutHoldMinutes: 15,
    maxAdvanceBookingDays: 30,
    globalDepositPaise: 0,
    depositRefundable: true,
    cancellationPolicy: '',
    depositPolicy: '',
    qrImageUrl: null,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ success: boolean; settings: SettingsState }>(
        '/api/admin/ops/payment-settings',
      );
      setForm(res.settings);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      await apiFetch('/api/admin/ops/payment-settings', {
        method: 'PUT',
        body: JSON.stringify({
          recipientName: form.recipientName,
          upiId: form.upiId,
          instructions: form.instructions,
          supportContact: form.supportContact,
          checkoutHoldMinutes: Number(form.checkoutHoldMinutes),
          maxAdvanceBookingDays: Number(form.maxAdvanceBookingDays),
          globalDepositPaise: Number(form.globalDepositPaise),
          depositRefundable: form.depositRefundable,
          cancellationPolicy: form.cancellationPolicy,
          depositPolicy: form.depositPolicy,
        }),
      });
      setMsg('Payment & booking settings saved successfully.');
      await loadSettings();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleQrUpload = async (file: File) => {
    setErr(null);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append('qr', file);
      await apiFetch('/api/admin/ops/payment-settings/qr', {
        method: 'POST',
        body: fd,
      });
      setMsg('UPI QR code updated.');
      await loadSettings();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to upload QR code.');
    }
  };

  const handleQrRemove = async () => {
    await apiFetch('/api/admin/ops/payment-settings/qr', {
      method: 'DELETE',
    });
    setMsg('UPI QR code removed.');
    await loadSettings();
  };

  return (
    <DashboardLayout title="Payment Settings" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-6">
        {err ? (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
            {err}
          </div>
        ) : null}
        {msg ? (
          <div className="flex items-center gap-2 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-sm text-[#166534]">
            <CheckCircle2 className="h-4 w-4" />
            {msg}
          </div>
        ) : null}

        {loading ? (
          <div className="flex items-center justify-center py-12 text-xs text-[#64748B]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#477BC4]" />
            Loading payment settings...
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* QR Code Panel */}
            <div className="rounded-[20px] border border-[#E3EAF2] bg-white p-6 shadow-xs lg:col-span-4">
              <h2 className="text-sm font-bold text-[#29384C]">
                UPI QR Code Image
              </h2>
              <p className="mt-1 text-xs text-[#64748B]">
                Students scan this QR during seat checkout.
              </p>

              <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-[#E3EAF2] bg-[#F4F8FF]/60 p-5">
                {form.qrImageUrl ? (
                  <img
                    src={form.qrImageUrl}
                    alt="Library UPI QR"
                    className="h-52 w-52 rounded-xl border border-[#E3EAF2] bg-white object-contain p-2"
                  />
                ) : (
                  <div className="flex h-48 w-48 flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-white text-center text-xs text-[#64748B]">
                    <QrCode className="mb-2 h-8 w-8 text-[#94A3B8]" />
                    No QR uploaded yet
                  </div>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#477BC4] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3A68A9]">
                    <Upload className="h-3.5 w-3.5" />
                    {form.qrImageUrl ? 'Replace QR' : 'Upload QR'}
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleQrUpload(f);
                      }}
                    />
                  </label>
                  {form.qrImageUrl ? (
                    <button
                      type="button"
                      onClick={() => void handleQrRemove()}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Settings Form */}
            <form
              onSubmit={handleSave}
              className="rounded-[20px] border border-[#E3EAF2] bg-white p-6 shadow-xs lg:col-span-8"
            >
              <h2 className="text-sm font-bold text-[#29384C]">
                UPI, Checkout Hold & Deposit Configuration
              </h2>

              <div className="mt-4 grid gap-4 sm:grid-cols-2 text-xs">
                <div>
                  <label className="mb-1 block font-semibold">
                    Recipient / Library Name
                  </label>
                  <input
                    required
                    value={form.recipientName}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, recipientName: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">UPI ID</label>
                  <input
                    value={form.upiId}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, upiId: e.target.value }))
                    }
                    placeholder="e.g. sankalplibrary@upi"
                    className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">
                    Checkout Hold Duration (Minutes)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={60}
                    value={form.checkoutHoldMinutes}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        checkoutHoldMinutes: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">
                    Global Default Deposit (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={Math.round(form.globalDepositPaise / 100)}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        globalDepositPaise: Number(e.target.value) * 100,
                      }))
                    }
                    className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2.5"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold">
                    Payment Instructions
                  </label>
                  <textarea
                    rows={2}
                    value={form.instructions}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, instructions: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold">
                    Cancellation & Refund Policy
                  </label>
                  <textarea
                    rows={2}
                    value={form.cancellationPolicy}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        cancellationPolicy: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2"
                  />
                </div>
              </div>

              <div className="mt-5 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#477BC4] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#3A68A9] disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {saving ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
