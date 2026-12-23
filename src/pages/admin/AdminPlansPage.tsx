import { useCallback, useEffect, useState } from 'react';
import { Award, Loader2, Pencil, Plus, X } from 'lucide-react';
import { CustomSelect } from '../../components/CustomSelect';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
import { ADMIN_NAV_ITEMS } from './AdminDashboardPage';

interface PlanRow {
  id: string;
  name: string;
  description: string | null;
  durationValue: number;
  durationUnit: 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS';
  baseFeePaise: number;
  depositPaise: number;
  discountPaise: number;
  isActive: boolean;
  displayOrder: number;
}

export default function AdminPlansPage() {
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PlanRow | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    description: '',
    durationValue: 1,
    durationUnit: 'MONTHS' as 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS',
    feeRupees: 0,
    depositRupees: 0,
    discountRupees: 0,
    isActive: false,
  });

  const loadPlans = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ success: boolean; plans: PlanRow[] }>(
        '/api/admin/ops/plans',
      );
      setPlans(res.plans);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load plans.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const openEdit = (p: PlanRow) => {
    setEditing(p);
    setForm({
      name: p.name,
      description: p.description || '',
      durationValue: p.durationValue,
      durationUnit: p.durationUnit,
      feeRupees: Math.round(p.baseFeePaise / 100),
      depositRupees: Math.round(p.depositPaise / 100),
      discountRupees: Math.round(p.discountPaise / 100),
      isActive: p.isActive,
    });
    setModalOpen(true);
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      description: '',
      durationValue: 1,
      durationUnit: 'MONTHS',
      feeRupees: 0,
      depositRupees: 0,
      discountRupees: 0,
      isActive: false,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: form.name,
        description: form.description || null,
        durationValue: Number(form.durationValue),
        durationUnit: form.durationUnit,
        baseFeePaise: Math.round(Number(form.feeRupees) * 100),
        depositPaise: Math.round(Number(form.depositRupees) * 100),
        discountPaise: Math.round(Number(form.discountRupees) * 100),
        isActive: form.isActive,
      };
      if (editing) {
        await apiFetch(`/api/admin/ops/plans/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/admin/ops/plans', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadPlans();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save plan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout title="Membership Plans" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#64748B]">
            Configure INR membership fees, security deposits, and durations. Plans
            remain inactive until a valid fee is configured.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#477BC4] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3A68A9]"
          >
            <Plus className="h-4 w-4" />
            Add Membership Plan
          </button>
        </div>

        {error ? (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="flex items-center justify-center py-12 text-xs text-[#64748B]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#477BC4]" />
            Loading membership plans...
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((p) => (
              <div
                key={p.id}
                className="flex flex-col rounded-[20px] border border-[#E3EAF2] bg-white p-5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E4EDFA] text-[#477BC4]">
                      <Award className="h-4 w-4" />
                    </span>
                    <div>
                      <h2 className="text-sm font-bold text-[#29384C]">
                        {p.name}
                      </h2>
                      <p className="text-[11px] text-[#64748B]">
                        {p.durationValue} {p.durationUnit.toLowerCase()}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                      p.isActive
                        ? 'bg-[#DCFCE7] text-[#166534]'
                        : 'bg-[#FEF3C7] text-[#92400E]'
                    }`}
                  >
                    {p.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-[#E3EAF2] bg-[#F4F8FF]/60 p-3 text-xs">
                  <div>
                    <p className="text-[#64748B]">Base Fee</p>
                    <p className="font-bold text-[#29384C]">
                      ₹{(p.baseFeePaise / 100).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">Deposit</p>
                    <p className="font-bold text-[#29384C]">
                      ₹{(p.depositPaise / 100).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>

                {p.description ? (
                  <p className="mt-3 text-xs text-[#64748B]">{p.description}</p>
                ) : null}

                <button
                  type="button"
                  onClick={() => openEdit(p)}
                  className="mt-4 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-white px-3.5 py-2 text-xs font-semibold text-[#477BC4] hover:bg-[#F4F8FF]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Configure Fee & Status
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#29384C]/35 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-2xl border border-[#E3EAF2] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E3EAF2] pb-3">
              <h3 className="text-base font-bold text-[#29384C]">
                {editing ? `Edit ${editing.name}` : 'Create Membership Plan'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="cursor-pointer rounded-lg p-1 text-[#64748B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold">Plan Name *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold">Duration</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={form.durationValue}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        durationValue: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Unit</label>
                  <CustomSelect
                    compact
                    value={form.durationUnit}
                    onChange={(v) =>
                      setForm((f) => ({
                        ...f,
                        durationUnit: v as typeof f.durationUnit,
                      }))
                    }
                    options={[
                      { value: 'DAYS', label: 'Days' },
                      { value: 'WEEKS', label: 'Weeks' },
                      { value: 'MONTHS', label: 'Months' },
                      { value: 'YEARS', label: 'Years' },
                    ]}
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block font-semibold">Fee (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.feeRupees}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        feeRupees: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">
                    Deposit (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.depositRupees}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        depositRupees: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">
                    Discount (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.discountRupees}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        discountRupees: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, description: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2"
                />
              </div>
              <label className="flex cursor-pointer items-center gap-2 font-semibold text-[#29384C]">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, isActive: e.target.checked }))
                  }
                />
                Activate plan for student bookings
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-[#E3EAF2] pt-4">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="cursor-pointer rounded-xl border border-[#E3EAF2] px-4 py-2 text-xs font-semibold text-[#64748B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="cursor-pointer rounded-xl bg-[#477BC4] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Plan'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
