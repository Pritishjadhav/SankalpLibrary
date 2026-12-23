import { useCallback, useEffect, useState } from 'react';
import { Eye, Loader2, Plus, Search, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { CustomSelect } from '../../components/CustomSelect';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
import { ADMIN_NAV_ITEMS } from './AdminDashboardPage';

interface BookingRow {
  id: string;
  bookingCode: string;
  startDate: string;
  endDate: string;
  bookingStatus: string;
  paymentStatus: string;
  totalPayablePaise: number;
  isOfflineBooking: boolean;
  student: { id: string; fullName: string; studentRegId: string | null };
  hall: { id: string; name: string };
  seat: { id: string; seatNumber: string };
  plan: { id: string; name: string };
}

export default function AdminBookingsPage() {
  const [searchParams] = useSearchParams();
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(
    searchParams.get('status') ?? '',
  );
  const [error, setError] = useState<string | null>(null);

  // Offline booking modal
  const [offlineOpen, setOfflineOpen] = useState(false);
  const [students, setStudents] = useState<
    Array<{ id: string; fullName: string; studentRegId: string | null }>
  >([]);
  const [halls, setHalls] = useState<Array<{ id: string; name: string }>>([]);
  const [seats, setSeats] = useState<
    Array<{ id: string; seatNumber: string; availabilityStatus: string }>
  >([]);
  const [slots, setSlots] = useState<Array<{ id: string; name: string }>>([]);
  const [plans, setPlans] = useState<Array<{ id: string; name: string }>>([]);

  const [offForm, setOffForm] = useState({
    studentId: '',
    hallId: '',
    seatId: '',
    timeSlotId: '',
    planId: '',
    startDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'CASH',
    transactionRef: '',
    notes: '',
  });
  const [submittingOffline, setSubmittingOffline] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter) qs.set('status', statusFilter);
      const res = await apiFetch<{ success: boolean; bookings: BookingRow[] }>(
        `/api/admin/ops/bookings?${qs.toString()}`,
      );
      setBookings(res.bookings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bookings.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const openOfflineModal = async () => {
    setOfflineOpen(true);
    try {
      const [studRes, hallRes, slotRes, planRes] = await Promise.all([
        apiFetch<{
          success: boolean;
          students: Array<{
            id: string;
            fullName: string;
            studentRegId: string | null;
          }>;
        }>('/api/admin/students?limit=200'),
        apiFetch<{
          success: boolean;
          halls: Array<{ id: string; name: string }>;
        }>('/api/admin/ops/halls'),
        apiFetch<{
          success: boolean;
          timeSlots: Array<{ id: string; name: string }>;
        }>('/api/admin/ops/time-slots'),
        apiFetch<{
          success: boolean;
          plans: Array<{ id: string; name: string; isActive: boolean }>;
        }>('/api/admin/ops/plans'),
      ]);
      setStudents(studRes.students);
      setHalls(hallRes.halls);
      setSlots(slotRes.timeSlots);
      setPlans(planRes.plans.filter((p) => p.isActive));
      if (hallRes.halls[0]) {
        const firstHallId = hallRes.halls[0].id;
        setOffForm((f) => ({
          ...f,
          hallId: firstHallId,
          timeSlotId: slotRes.timeSlots[0]?.id || '',
          planId: planRes.plans.find((p) => p.isActive)?.id || '',
        }));
        const sRes = await apiFetch<{
          success: boolean;
          seats: Array<{
            id: string;
            seatNumber: string;
            availabilityStatus: string;
          }>;
        }>(`/api/admin/ops/halls/${firstHallId}/seats`);
        setSeats(sRes.seats.filter((s) => s.availabilityStatus === 'AVAILABLE'));
      }
    } catch {
      // ignore
    }
  };

  const handleHallChange = async (hallId: string) => {
    setOffForm((f) => ({ ...f, hallId, seatId: '' }));
    const sRes = await apiFetch<{
      success: boolean;
      seats: Array<{
        id: string;
        seatNumber: string;
        availabilityStatus: string;
      }>;
    }>(`/api/admin/ops/halls/${hallId}/seats`);
    setSeats(sRes.seats.filter((s) => s.availabilityStatus === 'AVAILABLE'));
  };

  const handleCreateOffline = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingOffline(true);
    setError(null);
    try {
      await apiFetch('/api/admin/ops/bookings/offline', {
        method: 'POST',
        body: JSON.stringify(offForm),
      });
      setOfflineOpen(false);
      await loadBookings();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to create offline booking.',
      );
    } finally {
      setSubmittingOffline(false);
    }
  };

  return (
    <DashboardLayout title="Booking Management" navItems={ADMIN_NAV_ITEMS}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[#E3EAF2] bg-[#FFFFFF] p-4 shadow-xs">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search booking code, student, reg ID, seat..."
                className="w-full rounded-xl border border-[#E3EAF2] py-2 pr-3 pl-9 text-xs outline-none focus:border-[#477BC4]"
              />
            </div>
            <div className="w-48">
              <CustomSelect
                compact
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: '', label: 'All Statuses' },
                  { value: 'CONFIRMED', label: 'Confirmed' },
                  { value: 'PAYMENT_UNDER_REVIEW', label: 'Under Review' },
                  { value: 'CHECKOUT_HOLD', label: 'Checkout Hold' },
                  { value: 'CANCELLED', label: 'Cancelled' },
                ]}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => void openOfflineModal()}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#477BC4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3A68A9]"
          >
            <Plus className="h-4 w-4" />
            Create Offline Booking
          </button>
        </div>

        {error ? (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
            {error}
          </div>
        ) : null}

        <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-xs">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-xs text-[#64748B]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#477BC4]" />
              Loading bookings...
            </div>
          ) : bookings.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#64748B]">
              No bookings match your filters.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E3EAF2] text-[#64748B]">
                    <th className="py-2.5 pr-4 font-semibold">Code</th>
                    <th className="py-2.5 pr-4 font-semibold">Student</th>
                    <th className="py-2.5 pr-4 font-semibold">Hall & Seat</th>
                    <th className="py-2.5 pr-4 font-semibold">Plan</th>
                    <th className="py-2.5 pr-4 font-semibold">Total</th>
                    <th className="py-2.5 pr-4 font-semibold">Status</th>
                    <th className="py-2.5 font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3EAF2]">
                  {bookings.map((b) => (
                    <tr key={b.id}>
                      <td className="py-3 pr-4 font-bold text-[#477BC4]">
                        {b.bookingCode}
                        {b.isOfflineBooking ? (
                          <span className="ml-1.5 rounded bg-[#E4EDFA] px-1.5 py-0.5 text-[10px]">
                            Offline
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-[#29384C]">
                          {b.student.fullName}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {b.student.studentRegId || '-'}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-[#29384C]">
                        {b.hall.name} • <strong>{b.seat.seatNumber}</strong>
                      </td>
                      <td className="py-3 pr-4 text-[#64748B]">
                        {b.plan.name}
                        <span className="block text-[10px]">
                          {b.startDate.slice(0, 10)} → {b.endDate.slice(0, 10)}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-bold text-[#29384C]">
                        ₹{(b.totalPayablePaise / 100).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            b.bookingStatus === 'CONFIRMED'
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : b.bookingStatus === 'CANCELLED' ||
                                  b.bookingStatus === 'REJECTED'
                                ? 'bg-[#FEE2E2] text-[#991B1B]'
                                : 'bg-[#FEF3C7] text-[#92400E]'
                          }`}
                        >
                          {b.bookingStatus.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3">
                        <Link
                          to={`/admin/bookings/${b.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E3EAF2] bg-[#F4F8FF] px-2.5 py-1.5 text-[11px] font-semibold text-[#477BC4] hover:bg-[#E4EDFA]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {offlineOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#29384C]/35 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleCreateOffline}
            className="w-full max-w-lg rounded-2xl border border-[#E3EAF2] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E3EAF2] pb-3">
              <h3 className="text-base font-bold text-[#29384C]">
                Create Offline Seat Booking
              </h3>
              <button
                type="button"
                onClick={() => setOfflineOpen(false)}
                className="cursor-pointer rounded-lg p-1 text-[#64748B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid gap-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold">Student *</label>
                <CustomSelect
                  compact
                  value={offForm.studentId}
                  onChange={(v) => setOffForm((f) => ({ ...f, studentId: v }))}
                  options={students.map((s) => ({
                    value: s.id,
                    label: `${s.fullName} (${s.studentRegId || 'No ID'})`,
                  }))}
                  placeholder="Select registered student"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold">Hall *</label>
                  <CustomSelect
                    compact
                    value={offForm.hallId}
                    onChange={(v) => void handleHallChange(v)}
                    options={halls.map((h) => ({ value: h.id, label: h.name }))}
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Seat *</label>
                  <CustomSelect
                    compact
                    value={offForm.seatId}
                    onChange={(v) => setOffForm((f) => ({ ...f, seatId: v }))}
                    options={seats.map((s) => ({
                      value: s.id,
                      label: s.seatNumber,
                    }))}
                    placeholder="Choose seat"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold">Time Slot *</label>
                  <CustomSelect
                    compact
                    value={offForm.timeSlotId}
                    onChange={(v) =>
                      setOffForm((f) => ({ ...f, timeSlotId: v }))
                    }
                    options={slots.map((s) => ({ value: s.id, label: s.name }))}
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Plan *</label>
                  <CustomSelect
                    compact
                    value={offForm.planId}
                    onChange={(v) => setOffForm((f) => ({ ...f, planId: v }))}
                    options={plans.map((p) => ({ value: p.id, label: p.name }))}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold">
                    Start Date *
                  </label>
                  <input
                    type="date"
                    value={offForm.startDate}
                    onChange={(e) =>
                      setOffForm((f) => ({ ...f, startDate: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">
                    Payment Method
                  </label>
                  <CustomSelect
                    compact
                    value={offForm.paymentMethod}
                    onChange={(v) =>
                      setOffForm((f) => ({ ...f, paymentMethod: v }))
                    }
                    options={[
                      { value: 'CASH', label: 'Cash at Desk' },
                      { value: 'UPI_QR', label: 'UPI QR' },
                      { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
                    ]}
                  />
                </div>
              </div>
              <input
                type="text"
                placeholder="Notes / Reference (Optional)"
                value={offForm.notes}
                onChange={(e) =>
                  setOffForm((f) => ({ ...f, notes: e.target.value }))
                }
                className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-[#E3EAF2] pt-4">
              <button
                type="button"
                onClick={() => setOfflineOpen(false)}
                className="cursor-pointer rounded-xl border border-[#E3EAF2] px-4 py-2 text-xs font-semibold text-[#64748B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingOffline || !offForm.studentId || !offForm.seatId}
                className="cursor-pointer rounded-xl bg-[#477BC4] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {submittingOffline ? 'Creating...' : 'Confirm Offline Booking'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
