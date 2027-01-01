import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowRightLeft,
  Clock,
  Loader2,
  Plus,
  RefreshCw,
  Settings2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { CustomSelect } from '../../components/CustomSelect';
import { HallFloorPlan } from '../../components/HallFloorPlan';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
import { ADMIN_NAV_ITEMS } from './AdminDashboardPage';

const FACILITY_PRESETS = [
  'Individual study cabins',
  'Comfortable seating',
  'Wi-Fi',
  'Charging sockets',
  'Drinking water',
  'Air conditioning',
  'Fans and ventilation',
  'CCTV security',
  'Washroom facilities',
  'Natural lighting',
  'Quiet study environment',
  'Locker facility',
];

interface HallItem {
  id: string;
  code: string;
  name: string;
  description: string;
  genderEligibility: 'BOYS_AND_GIRLS' | 'BOYS_ONLY' | 'GIRLS_ONLY';
  totalCapacity: number;
  openingHours: string;
  photoUrl: string | null;
  isActive: boolean;
  isUnderMaintenance: boolean;
  supportsTimeSlots: boolean;
  allowSharedSlotBooking: boolean;
  facilities: Array<{ id: string; name: string; isEnabled: boolean }>;
  seatLayout: {
    rows: number;
    columns: number;
    aisleAfterCols: number[];
    entranceLabel: string;
  } | null;
  hallTimeSlots: Array<{
    timeSlotId: string;
    timeSlot: { id: string; name: string; startTime: string; endTime: string };
  }>;
}

interface SeatNode {
  id: string;
  seatNumber: string;
  rowIndex: number;
  colIndex: number;
  side?: string | null;
  positionOrder?: number | null;
  status: string;
  maintenanceNote: string | null;
  availabilityStatus: 'AVAILABLE' | 'CONFIRMED' | 'TEMP_RESERVED' | 'MAINTENANCE';
  occupant: {
    bookingId: string;
    bookingCode: string;
    bookingStatus: string;
    paymentStatus: string;
    studentName: string;
    studentRegId: string | null;
    photoUrl: string | null;
    slotName: string;
    planName: string;
    startDate: string;
    endDate: string;
    baseFeePaise: number;
    depositPaise: number;
    totalPayablePaise: number;
    paidPaise: number;
    latestPaymentId: string | null;
    hasPaymentProof: boolean;
  } | null;
}

interface UpcomingConfirmedItem {
  bookingId: string;
  bookingCode: string;
  seatId: string;
  seatNumber: string;
  studentName: string;
  studentRegId: string | null;
  slotName: string;
  startDate: string;
  endDate: string;
  paymentStatus: string;
  depositVerificationStatus: string;
}

interface TimeSlotItem {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  isFullDay: boolean;
  isActive: boolean;
}

export default function AdminHallsPage() {
  const [halls, setHalls] = useState<HallItem[]>([]);
  const [timeSlots, setTimeSlots] = useState<TimeSlotItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [selectedHallId, setSelectedHallId] = useState<string>('');
  const [seats, setSeats] = useState<SeatNode[]>([]);
  const [layout, setLayout] = useState<{
    rows: number;
    columns: number;
    aisleAfterCols: number[];
    entranceLabel: string;
  } | null>(null);
  const [upcomingConfirmed, setUpcomingConfirmed] = useState<
    UpcomingConfirmedItem[]
  >([]);
  const [viewDate, setViewDate] = useState<string>(() =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
      new Date(),
    ),
  );
  const [includeUpcoming, setIncludeUpcoming] = useState(false);
  const [loadingSeats, setLoadingSeats] = useState(false);

  // Selected seat modal
  const [activeSeat, setActiveSeat] = useState<SeatNode | null>(null);
  const [transferSeatId, setTransferSeatId] = useState('');
  const [seatReason, setSeatReason] = useState('');
  const [seatBusy, setSeatBusy] = useState(false);

  // Create / Edit Hall Modal
  const [hallModalOpen, setHallModalOpen] = useState(false);
  const [editingHall, setEditingHall] = useState<HallItem | null>(null);
  const [hallForm, setHallForm] = useState({
    code: '',
    name: '',
    description: '',
    genderEligibility: 'BOYS_AND_GIRLS' as
      | 'BOYS_AND_GIRLS'
      | 'BOYS_ONLY'
      | 'GIRLS_ONLY',
    seatPrefix: 'H',
    totalCapacity: 30,
    rows: 5,
    columns: 6,
    openingHours: '06:00 AM – 10:00 PM',
    isActive: true,
    isUnderMaintenance: false,
    supportsTimeSlots: false,
    allowSharedSlotBooking: false,
    facilities: [] as string[],
    timeSlotIds: [] as string[],
  });
  const [savingHall, setSavingHall] = useState(false);

  const [searchParams] = useSearchParams();
  const requestedHallId = searchParams.get('hallId') || '';

  const seatsRequestIdRef = useRef(0);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [hallsRes, slotsRes] = await Promise.all([
        apiFetch<{ success: boolean; halls: HallItem[] }>('/api/admin/ops/halls', {
          cache: 'no-store',
        }),
        apiFetch<{ success: boolean; timeSlots: TimeSlotItem[] }>(
          '/api/admin/ops/time-slots',
          { cache: 'no-store' },
        ),
      ]);
      setHalls(hallsRes.halls);
      setTimeSlots(slotsRes.timeSlots);
      if (hallsRes.halls.length > 0 && !selectedHallId) {
        const matched = requestedHallId
          ? hallsRes.halls.find((h) => h.id === requestedHallId)
          : null;
        setSelectedHallId(matched ? matched.id : hallsRes.halls[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load halls.');
    } finally {
      setLoading(false);
    }
  }, [selectedHallId, requestedHallId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const loadSeats = useCallback(
    async (hallId: string) => {
      if (!hallId) return;
      const reqId = ++seatsRequestIdRef.current;
      setLoadingSeats(true);
      try {
        const params = new URLSearchParams();
        if (viewDate) params.set('date', viewDate);
        if (includeUpcoming) params.set('includeUpcoming', 'true');
        const res = await apiFetch<{
          success: boolean;
          upcomingConfirmedBookings?: UpcomingConfirmedItem[];
          hall: {
            layout: {
              rows: number;
              columns: number;
              aisleAfterCols: number[];
              entranceLabel: string;
            } | null;
          };
          seats: SeatNode[];
        }>(`/api/admin/ops/halls/${hallId}/seats?${params.toString()}`, {
          cache: 'no-store',
        });
        if (reqId !== seatsRequestIdRef.current) return;
        setSeats(res.seats);
        setLayout(res.hall.layout);
        setUpcomingConfirmed(res.upcomingConfirmedBookings ?? []);
      } catch (err) {
        if (reqId !== seatsRequestIdRef.current) return;
        setError(
          err instanceof Error ? err.message : 'Failed to load seat map.',
        );
      } finally {
        if (reqId === seatsRequestIdRef.current) {
          setLoadingSeats(false);
        }
      }
    },
    [viewDate, includeUpcoming],
  );

  useEffect(() => {
    if (selectedHallId) void loadSeats(selectedHallId);
  }, [selectedHallId, loadSeats]);

  useEffect(() => {
    if (!selectedHallId) return;
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void loadSeats(selectedHallId);
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [selectedHallId, loadSeats]);

  const availableSeatsForTransfer = useMemo(
    () => seats.filter((s) => s.availabilityStatus === 'AVAILABLE'),
    [seats],
  );

  const selectedHall = useMemo(
    () => halls.find((h) => h.id === selectedHallId) ?? null,
    [halls, selectedHallId],
  );

  const openEditModal = (hall: HallItem) => {
    setEditingHall(hall);
    setHallForm({
      code: hall.code,
      name: hall.name,
      description: hall.description,
      genderEligibility: hall.genderEligibility,
      seatPrefix: 'S',
      totalCapacity: hall.totalCapacity,
      rows: hall.seatLayout?.rows ?? 5,
      columns: hall.seatLayout?.columns ?? 10,
      openingHours: hall.openingHours,
      isActive: hall.isActive,
      isUnderMaintenance: hall.isUnderMaintenance,
      supportsTimeSlots: hall.supportsTimeSlots,
      allowSharedSlotBooking: hall.allowSharedSlotBooking,
      facilities: hall.facilities.filter((f) => f.isEnabled).map((f) => f.name),
      timeSlotIds: hall.hallTimeSlots.map((t) => t.timeSlotId),
    });
    setHallModalOpen(true);
  };

  const openCreateModal = () => {
    setEditingHall(null);
    setHallForm({
      code: `HALL-0${halls.length + 1}`,
      name: '',
      description: '',
      genderEligibility: 'BOYS_AND_GIRLS',
      seatPrefix: `H${halls.length + 1}`,
      totalCapacity: 30,
      rows: 5,
      columns: 6,
      openingHours: '06:00 AM – 10:00 PM',
      isActive: true,
      isUnderMaintenance: false,
      supportsTimeSlots: false,
      allowSharedSlotBooking: false,
      facilities: ['Comfortable seating', 'Quiet study environment'],
      timeSlotIds: timeSlots.filter((t) => t.isFullDay).map((t) => t.id),
    });
    setHallModalOpen(true);
  };

  const handleSaveHall = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingHall(true);
    setError(null);
    try {
      if (editingHall) {
        await apiFetch(`/api/admin/ops/halls/${editingHall.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: hallForm.name,
            description: hallForm.description,
            genderEligibility: hallForm.genderEligibility,
            totalCapacity: Number(hallForm.totalCapacity),
            rows: Number(hallForm.rows),
            columns: Number(hallForm.columns),
            openingHours: hallForm.openingHours,
            isActive: hallForm.isActive,
            isUnderMaintenance: hallForm.isUnderMaintenance,
            supportsTimeSlots: hallForm.supportsTimeSlots,
            allowSharedSlotBooking: hallForm.allowSharedSlotBooking,
            facilities: hallForm.facilities.map((name) => ({
              name,
              isEnabled: true,
            })),
            timeSlotIds: hallForm.timeSlotIds,
          }),
        });
        setSuccessMsg('Study hall updated successfully.');
      } else {
        await apiFetch('/api/admin/ops/halls', {
          method: 'POST',
          body: JSON.stringify({
            ...hallForm,
            totalCapacity: Number(hallForm.totalCapacity),
            rows: Number(hallForm.rows),
            columns: Number(hallForm.columns),
          }),
        });
        setSuccessMsg('New study hall created.');
      }
      setHallModalOpen(false);
      await loadData();
      if (selectedHallId) await loadSeats(selectedHallId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save hall.');
    } finally {
      setSavingHall(false);
    }
  };

  const handleHallPhotoUpload = async (hallId: string, file: File) => {
    try {
      const fd = new FormData();
      fd.append('photo', file);
      await apiFetch(`/api/admin/ops/halls/${hallId}/photo`, {
        method: 'POST',
        body: fd,
      });
      setSuccessMsg('Hall photograph updated.');
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to upload hall photo.',
      );
    }
  };

  const handleSeatAction = async (
    action:
      | 'SET_MAINTENANCE'
      | 'RESTORE_AVAILABLE'
      | 'TRANSFER_SEAT'
      | 'RELEASE_RESERVATION'
      | 'EXTEND_MEMBERSHIP',
    extraDays?: number,
  ) => {
    if (!activeSeat) return;
    setSeatBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/ops/seats/${activeSeat.id}/action`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          bookingId: activeSeat.occupant?.bookingId,
          targetSeatId: transferSeatId || undefined,
          extraDays,
          reason: seatReason || undefined,
        }),
      });
      setSuccessMsg('Seat updated successfully.');
      setActiveSeat(null);
      setTransferSeatId('');
      setSeatReason('');
      await loadSeats(selectedHallId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Seat action could not complete.',
      );
    } finally {
      setSeatBusy(false);
    }
  };

  return (
    <DashboardLayout
      title="Hall & Seat Management"
      navItems={ADMIN_NAV_ITEMS}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#64748B]">
            Configure study halls, facilities, time slots, and manage individual
            seat cabins interactively.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#477BC4] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#3A68A9]"
          >
            <Plus className="h-4 w-4" />
            Add Study Hall
          </button>
        </div>

        {error ? (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
            {error}
          </div>
        ) : null}
        {successMsg ? (
          <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-sm text-[#166534]">
            {successMsg}
          </div>
        ) : null}

        {loading ? (
          <div className="flex items-center justify-center py-12 text-sm text-[#64748B]">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#477BC4]" />
            Loading halls...
          </div>
        ) : (
          <>
            {/* Hall Selector Cards */}
            <div className="grid gap-4 md:grid-cols-3">
              {halls.map((h) => (
                <div
                  key={h.id}
                  className={`rounded-[18px] border p-4 transition-all ${
                    selectedHallId === h.id
                      ? 'border-[#477BC4] bg-[#F4F8FF]/70 shadow-sm'
                      : 'border-[#E3EAF2] bg-[#FFFFFF]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedHallId(h.id)}
                      className="cursor-pointer text-left"
                    >
                      <span className="text-[11px] font-bold text-[#477BC4]">
                        {h.code}
                      </span>
                      <h2 className="text-sm font-bold text-[#29384C]">
                        {h.name}
                      </h2>
                      <p className="mt-0.5 text-xs text-[#64748B]">
                        {h.totalCapacity} Seats •{' '}
                        {h.genderEligibility.replace(/_/g, ' ')}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(h)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E3EAF2] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#29384C] hover:bg-[#F4F8FF]"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-[#E3EAF2] pt-2.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 text-[#64748B]">
                      <Clock className="h-3 w-3 text-[#477BC4]" />
                      {h.openingHours}
                    </span>
                    <label className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#477BC4] hover:underline">
                      <Upload className="h-3 w-3" />
                      Photo
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleHallPhotoUpload(h.id, file);
                        }}
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>

            {/* Interactive Seat Map Inspector */}
            {selectedHall ? (
              <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E3EAF2] pb-4">
                  <div>
                    <h3 className="text-base font-bold text-[#29384C]">
                      {selectedHall.name} — Live Seat Layout
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Click any seat to inspect occupant details, transfer
                      seats, or toggle maintenance.
                    </p>
                    {seats.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold">
                        <span className="rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[#29384C]">
                          Total: {seats.length}
                        </span>
                        <span className="rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[#047857]">
                          Available: {seats.filter((s) => s.availabilityStatus === 'AVAILABLE').length}
                        </span>
                        <span className="rounded-md bg-[#FFF1F2] px-2 py-0.5 text-[#BE123C]">
                          Confirmed: {seats.filter((s) => s.availabilityStatus === 'CONFIRMED').length}
                        </span>
                        <span className="rounded-md bg-[#FFF7ED] px-2 py-0.5 text-[#C2410C]">
                          Temp Reserved: {seats.filter((s) => s.availabilityStatus === 'TEMP_RESERVED').length}
                        </span>
                        <span className="rounded-md bg-[#F3F4F6] px-2 py-0.5 text-[#4B5563]">
                          Blocked: {seats.filter((s) => s.availabilityStatus === 'MAINTENANCE').length}
                        </span>
                        {upcomingConfirmed.length > 0 ? (
                          <span className="rounded-md bg-[#EEF2FF] px-2 py-0.5 text-[#3730A3]">
                            Upcoming Confirmed: {upcomingConfirmed.length}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      aria-label="Seat layout view date"
                      value={viewDate}
                      onChange={(e) => {
                        setIncludeUpcoming(false);
                        setViewDate(e.target.value);
                      }}
                      className="rounded-xl border border-[#E3EAF2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#29384C]"
                    />
                    <button
                      type="button"
                      onClick={() => setIncludeUpcoming((prev) => !prev)}
                      className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        includeUpcoming
                          ? 'border-[#477BC4] bg-[#477BC4] text-white'
                          : 'border-[#E3EAF2] bg-white text-[#29384C] hover:bg-[#F4F8FF]'
                      }`}
                    >
                      {includeUpcoming
                        ? 'Showing Active + Upcoming'
                        : 'Include Upcoming'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void loadSeats(selectedHall.id)}
                      disabled={loadingSeats}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-white px-3 py-1.5 text-xs font-semibold text-[#477BC4] hover:bg-[#F4F8FF] disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${loadingSeats ? 'animate-spin' : ''}`}
                      />
                      Refresh
                    </button>
                  </div>
                </div>

                {upcomingConfirmed.length > 0 && !includeUpcoming ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF]/70 px-3.5 py-2.5 text-xs text-[#312E81]">
                    <div>
                      <span className="font-bold">
                        {upcomingConfirmed.length} Upcoming Confirmed{' '}
                        {upcomingConfirmed.length === 1 ? 'Seat' : 'Seats'}:
                      </span>{' '}
                      {upcomingConfirmed
                        .map(
                          (u) =>
                            `${u.seatNumber} (${u.studentName}, starts ${u.startDate})`,
                        )
                        .join(' • ')}
                    </div>
                    <button
                      type="button"
                      onClick={() => setIncludeUpcoming(true)}
                      className="cursor-pointer rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3730A3] shadow-2xs hover:bg-[#E0E7FF]"
                    >
                      View All Confirmed on Map
                    </button>
                  </div>
                ) : null}

                <div className="mt-4">
                  <HallFloorPlan
                    hallCode={selectedHall.code}
                    seats={seats}
                    selectedSeatId={activeSeat?.id}
                    onSelectSeat={(seat) => {
                      const full = seats.find((s) => s.id === seat.id) ?? null;
                      setActiveSeat(full);
                    }}
                    allowSelectingUnavailable
                    aisleAfterCols={layout?.aisleAfterCols ?? []}
                    entranceLabel={layout?.entranceLabel || 'Main Entrance'}
                  />
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* Seat Action Modal */}
      {activeSeat ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#29384C]/35 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-[#E3EAF2] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E3EAF2] pb-3">
              <h3 className="text-base font-bold text-[#29384C]">
                Seat {activeSeat.seatNumber}
              </h3>
              <button
                type="button"
                onClick={() => setActiveSeat(null)}
                className="cursor-pointer rounded-lg p-1 text-[#64748B] hover:bg-[#F4F8FF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] px-3 py-2">
                <span>
                  Row <strong>{activeSeat.rowIndex}</strong>
                  {activeSeat.side ? ` • ${activeSeat.side} Side` : ''}
                </span>
                <span className="font-bold text-[#29384C]">
                  {activeSeat.availabilityStatus}
                </span>
              </div>

              {activeSeat.occupant ? (
                <div className="rounded-xl border border-[#E3EAF2] bg-[#F4F8FF]/60 p-3.5">
                  <div className="flex items-center gap-3">
                    {activeSeat.occupant.photoUrl ? (
                      <img
                        src={activeSeat.occupant.photoUrl}
                        alt={activeSeat.occupant.studentName}
                        className="h-11 w-11 shrink-0 rounded-full border border-[#E3EAF2] object-cover"
                      />
                    ) : (
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#E3EAF2] bg-white font-bold text-[#477BC4]">
                        {activeSeat.occupant.studentName.slice(0, 1)}
                      </span>
                    )}
                    <div>
                      <p className="font-bold text-[#29384C]">
                        {activeSeat.occupant.studentName}
                      </p>
                      <p className="text-[11px] font-medium text-[#477BC4]">
                        {activeSeat.occupant.studentRegId || 'Student'} •{' '}
                        {activeSeat.occupant.bookingCode}
                      </p>
                    </div>
                  </div>

                  <dl className="mt-3 space-y-1.5 border-t border-[#E3EAF2] pt-2.5 text-[11px]">
                    <div className="flex justify-between">
                      <dt className="text-[#64748B]">Plan & Slot</dt>
                      <dd className="font-semibold text-[#29384C]">
                        {activeSeat.occupant.planName} ({activeSeat.occupant.slotName})
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[#64748B]">Validity</dt>
                      <dd className="font-semibold text-[#29384C]">
                        {activeSeat.occupant.startDate} → {activeSeat.occupant.endDate}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[#64748B]">Booking / Payment</dt>
                      <dd className="font-semibold text-[#29384C]">
                        {activeSeat.occupant.bookingStatus} /{' '}
                        {activeSeat.occupant.paymentStatus}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[#64748B]">Fee / Deposit / Paid</dt>
                      <dd className="font-semibold text-[#29384C]">
                        ₹{(activeSeat.occupant.baseFeePaise / 100).toLocaleString('en-IN')} / ₹
                        {(activeSeat.occupant.depositPaise / 100).toLocaleString('en-IN')} / ₹
                        {(activeSeat.occupant.paidPaise / 100).toLocaleString('en-IN')}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-3 space-y-2 border-t border-[#E3EAF2] pt-3">
                    <label className="block font-semibold text-[#29384C]">
                      Transfer to Available Seat
                    </label>
                    <CustomSelect
                      compact
                      value={transferSeatId}
                      onChange={setTransferSeatId}
                      options={availableSeatsForTransfer.map((s) => ({
                        value: s.id,
                        label: s.seatNumber,
                      }))}
                      placeholder="Choose target seat"
                    />
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={!transferSeatId || seatBusy}
                        onClick={() => void handleSeatAction('TRANSFER_SEAT')}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#477BC4] px-3 py-1.5 font-semibold text-white disabled:opacity-50"
                      >
                        <ArrowRightLeft className="h-3 w-3" />
                        Transfer Seat
                      </button>
                      <button
                        type="button"
                        disabled={seatBusy}
                        onClick={() =>
                          void handleSeatAction('EXTEND_MEMBERSHIP', 7)
                        }
                        className="cursor-pointer rounded-lg border border-[#E3EAF2] bg-white px-3 py-1.5 font-semibold text-[#29384C]"
                      >
                        +7 Days
                      </button>
                      {activeSeat.occupant.hasPaymentProof &&
                      activeSeat.occupant.latestPaymentId ? (
                        <a
                          href={`/api/admin/ops/payments/${activeSeat.occupant.latestPaymentId}/proof`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#477BC4]/40 bg-white px-3 py-1.5 font-semibold text-[#477BC4] hover:bg-[#F4F8FF]"
                        >
                          View Proof
                        </a>
                      ) : null}
                      <button
                        type="button"
                        disabled={seatBusy}
                        onClick={() =>
                          void handleSeatAction('RELEASE_RESERVATION')
                        }
                        className="cursor-pointer rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 font-semibold text-[#B91C1C]"
                      >
                        Release / Cancel
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={seatReason}
                    onChange={(e) => setSeatReason(e.target.value)}
                    placeholder="Maintenance reason (optional)"
                    className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2 text-xs"
                  />
                  {activeSeat.availabilityStatus === 'MAINTENANCE' ? (
                    <button
                      type="button"
                      disabled={seatBusy}
                      onClick={() => void handleSeatAction('RESTORE_AVAILABLE')}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 py-2.5 font-semibold text-white"
                    >
                      Restore Seat to Available
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={seatBusy}
                      onClick={() => void handleSeatAction('SET_MAINTENANCE')}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#D97706] px-4 py-2.5 font-semibold text-white"
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      Block Seat for Maintenance
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Create / Edit Hall Modal */}
      {hallModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#29384C]/35 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleSaveHall}
            className="my-8 w-full max-w-2xl rounded-2xl border border-[#E3EAF2] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E3EAF2] pb-3">
              <h3 className="text-base font-bold text-[#29384C]">
                {editingHall ? `Edit ${editingHall.name}` : 'Add New Study Hall'}
              </h3>
              <button
                type="button"
                onClick={() => setHallModalOpen(false)}
                className="cursor-pointer rounded-lg p-1 text-[#64748B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 text-xs">
              {!editingHall ? (
                <div>
                  <label className="mb-1 block font-semibold text-[#29384C]">
                    Hall Code *
                  </label>
                  <input
                    required
                    value={hallForm.code}
                    onChange={(e) =>
                      setHallForm((f) => ({ ...f, code: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2"
                  />
                </div>
              ) : null}
              <div>
                <label className="mb-1 block font-semibold text-[#29384C]">
                  Hall Name *
                </label>
                <input
                  required
                  value={hallForm.name}
                  onChange={(e) =>
                    setHallForm((f) => ({ ...f, name: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#29384C]">
                  Gender Eligibility
                </label>
                <CustomSelect
                  compact
                  value={hallForm.genderEligibility}
                  onChange={(v) =>
                    setHallForm((f) => ({
                      ...f,
                      genderEligibility: v as typeof f.genderEligibility,
                    }))
                  }
                  options={[
                    { value: 'BOYS_AND_GIRLS', label: 'Boys & Girls' },
                    { value: 'BOYS_ONLY', label: 'Boys Only' },
                    { value: 'GIRLS_ONLY', label: 'Girls Only' },
                  ]}
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#29384C]">
                  Opening Hours
                </label>
                <input
                  value={hallForm.openingHours}
                  onChange={(e) =>
                    setHallForm((f) => ({ ...f, openingHours: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#29384C]">
                  Total Seating Capacity
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={hallForm.totalCapacity}
                  onChange={(e) =>
                    setHallForm((f) => ({
                      ...f,
                      totalCapacity: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block font-semibold text-[#29384C]">
                    Rows
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={hallForm.rows}
                    onChange={(e) =>
                      setHallForm((f) => ({
                        ...f,
                        rows: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#29384C]">
                    Columns
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={hallForm.columns}
                    onChange={(e) =>
                      setHallForm((f) => ({
                        ...f,
                        columns: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold text-[#29384C]">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={hallForm.description}
                  onChange={(e) =>
                    setHallForm((f) => ({ ...f, description: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[#E3EAF2] px-3 py-2"
                />
              </div>

              <div className="sm:col-span-2">
                <p className="mb-1.5 font-semibold text-[#29384C]">
                  Enabled Facilities (only checked facilities are shown to
                  students)
                </p>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {FACILITY_PRESETS.map((fac) => {
                    const checked = hallForm.facilities.includes(fac);
                    return (
                      <label
                        key={fac}
                        className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[#475569]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setHallForm((f) => ({
                              ...f,
                              facilities: e.target.checked
                                ? [...f.facilities, fac]
                                : f.facilities.filter((x) => x !== fac),
                            }))
                          }
                        />
                        {fac}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="sm:col-span-2 flex flex-wrap gap-4 pt-1">
                <label className="flex cursor-pointer items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={hallForm.supportsTimeSlots}
                    onChange={(e) =>
                      setHallForm((f) => ({
                        ...f,
                        supportsTimeSlots: e.target.checked,
                      }))
                    }
                  />
                  Enable Study Time Slots
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={hallForm.allowSharedSlotBooking}
                    onChange={(e) =>
                      setHallForm((f) => ({
                        ...f,
                        allowSharedSlotBooking: e.target.checked,
                      }))
                    }
                  />
                  Allow Shared Non-Overlapping Slots on Same Seat
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={hallForm.isUnderMaintenance}
                    onChange={(e) =>
                      setHallForm((f) => ({
                        ...f,
                        isUnderMaintenance: e.target.checked,
                      }))
                    }
                  />
                  Under Maintenance
                </label>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t border-[#E3EAF2] pt-4">
              <button
                type="button"
                onClick={() => setHallModalOpen(false)}
                className="cursor-pointer rounded-xl border border-[#E3EAF2] px-4 py-2 text-xs font-semibold text-[#64748B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingHall}
                className="cursor-pointer rounded-xl bg-[#477BC4] px-5 py-2 text-xs font-semibold text-white hover:bg-[#3A68A9] disabled:opacity-50"
              >
                {savingHall ? 'Saving...' : 'Save Hall'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
