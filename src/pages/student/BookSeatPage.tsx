import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Armchair,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  Lock,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CustomSelect } from '../../components/CustomSelect';
import { HallFloorPlan } from '../../components/HallFloorPlan';
import { PaymentSubmissionPanel } from '../../components/PaymentSubmissionPanel';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
import {
  formatCalendarDateIn,
  formatInr,
  getLastDayOfMonthIso,
  type MonthChargeLine,
} from '../../utils/membershipBilling';
import { STUDENT_NAV_ITEMS } from './StudentDashboardPage';

interface HallCard {
  id: string;
  code: string;
  name: string;
  description: string;
  genderEligibility: 'BOYS_AND_GIRLS' | 'BOYS_ONLY' | 'GIRLS_ONLY';
  totalCapacity: number;
  openingHours: string;
  photoUrl: string | null;
  isUnderMaintenance: boolean;
  maintenanceNote: string | null;
  supportsTimeSlots: boolean;
  allowSharedSlotBooking: boolean;
  eligible: boolean;
  eligibilityReason?: string;
  availableSeats: number;
  bookedSeats: number;
  temporarilyReservedSeats: number;
  maintenanceSeats: number;
  startingPricePaise: number | null;
  facilities: Array<{ id: string; name: string }>;
  timeSlots: Array<{
    id: string;
    name: string;
    startTime: string;
    endTime: string;
    isFullDay: boolean;
  }>;
}

interface PlanOption {
  id: string;
  name: string;
  description: string | null;
  durationValue: number;
  durationUnit: string;
  baseFeePaise: number;
  depositPaise: number;
  discountPaise: number;
}

interface SeatNode {
  id: string;
  seatNumber: string;
  rowIndex: number;
  colIndex: number;
  side?: string | null;
  positionOrder?: number | null;
  availabilityStatus: 'AVAILABLE' | 'CONFIRMED' | 'TEMP_RESERVED' | 'MAINTENANCE';
}

interface SeatMapResponse {
  success: boolean;
  hall: {
    id: string;
    code: string;
    name: string;
    seatLayout: {
      rows: number;
      columns: number;
      aisleAfterCols: number[];
      entranceLabel: string;
    } | null;
    timeSlots: Array<{
      id: string;
      name: string;
      startTime: string;
      endTime: string;
      isFullDay: boolean;
    }>;
  };
  seats: SeatNode[];
}

interface PreviewSummary {
  startDate: string;
  planStartDate: string;
  endMonth?: string;
  endDate: string;
  totalDays?: number;
  fullMonths?: number;
  monthlyFeePaise?: number;
  totalMembershipFeePaise?: number;
  monthBreakdown?: MonthChargeLine[];
  durationValue: number;
  durationUnit: string;
  planName: string;
  admissionType?: 'OLD_ADMISSION' | 'NEW_ADMISSION';
  depositVerificationStatus?: string;
  extraDays: number;
  extraDayRatePaise: number;
  extraChargesPaise: number;
  baseFeePaise: number;
  depositPaise: number;
  carryForwardAppliedPaise: number;
  discountPaise: number;
  totalPayablePaise: number;
  paymentSettings: {
    recipientName: string;
    upiId: string;
    instructions: string;
    supportContact: string;
    checkoutHoldMinutes: number;
    cancellationPolicy: string;
    depositPolicy: string;
    qrUrl: string | null;
  };
}

interface HoldBooking {
  id: string;
  bookingCode: string;
  holdExpiresAt: string;
  totalPayablePaise: number;
  seat: { seatNumber: string };
  hall: { name: string };
  plan: { name: string };
  timeSlot: { name: string };
}

export default function BookSeatPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isRenewMode = searchParams.get('renew') === '1';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [eligibility, setEligibility] = useState<{
    profileComplete: boolean;
    completionPercentage: number;
    missingFields: string[];
    gender: string | null;
  }>({
    profileComplete: false,
    completionPercentage: 0,
    missingFields: [],
    gender: null,
  });

  const [halls, setHalls] = useState<HallCard[]>([]);
  const [plans, setPlans] = useState<PlanOption[]>([]);

  const [selectedHall, setSelectedHall] = useState<HallCard | null>(null);
  const [seatMap, setSeatMap] = useState<SeatMapResponse | null>(null);
  const [loadingSeats, setLoadingSeats] = useState(false);

  const [selectedSeatId, setSelectedSeatId] = useState<string>('');
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [admissionType, setAdmissionType] = useState<
    'OLD_ADMISSION' | 'NEW_ADMISSION' | ''
  >('');
  const [startDate, setStartDate] = useState<string>('');
  const [endMonth, setEndMonth] = useState<string>('');
  const [carryForwardDeposit, setCarryForwardDeposit] = useState<boolean>(isRenewMode);

  const [preview, setPreview] = useState<PreviewSummary | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [creatingHold, setCreatingHold] = useState(false);

  // Checkout Step
  const [activeHold, setActiveHold] = useState<HoldBooking | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const loadHalls = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, activeHoldRes] = await Promise.all([
        apiFetch<{
          success: boolean;
          eligibility: {
            profileComplete: boolean;
            completionPercentage?: number;
            missingFields: string[];
            gender: string | null;
          };
          halls: HallCard[];
          plans: PlanOption[];
        }>('/api/booking/halls'),
        apiFetch<{
          success: boolean;
          booking: HoldBooking | null;
          summary: PreviewSummary | null;
        }>('/api/booking/active-hold').catch(() => ({
          success: true,
          booking: null,
          summary: null,
        })),
      ]);
      setEligibility({
        ...res.eligibility,
        completionPercentage: res.eligibility.completionPercentage ?? 0,
      });
      setHalls(res.halls);
      setPlans(res.plans);
      if (res.plans.length > 0) {
        const monthlyBase =
          res.plans.find(
            (p) => p.durationUnit === 'MONTHS' && p.durationValue === 1,
          ) ?? res.plans[0];
        setSelectedPlanId((prev) => prev || monthlyBase.id);
      }
      if (!isRenewMode && activeHoldRes?.booking && activeHoldRes?.summary) {
        setActiveHold(activeHoldRes.booking);
        setPreview(activeHoldRes.summary);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load study halls.',
      );
    } finally {
      setLoading(false);
    }
  }, [isRenewMode]);

  useEffect(() => {
    void loadHalls();
  }, [loadHalls]);

  const loadSeatMap = useCallback(
    async (
      hallId: string,
      slotId: string,
      planId: string,
      date: string,
      endYm: string,
    ) => {
      setLoadingSeats(true);
      setError(null);
      try {
        const qs = new URLSearchParams();
        if (date) qs.set('startDate', date);
        if (endYm) qs.set('endMonth', endYm);
        if (planId) qs.set('planId', planId);
        if (slotId) qs.set('timeSlotId', slotId);
        const res = await apiFetch<SeatMapResponse>(
          `/api/booking/halls/${hallId}/seats?${qs.toString()}`,
        );
        setSeatMap(res);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to load seat map.',
        );
      } finally {
        setLoadingSeats(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!selectedHall || activeHold) return;
    void loadSeatMap(
      selectedHall.id,
      selectedSlotId,
      selectedPlanId,
      startDate,
      endMonth,
    );
    const timer = window.setInterval(() => {
      void loadSeatMap(
        selectedHall.id,
        selectedSlotId,
        selectedPlanId,
        startDate,
        endMonth,
      );
    }, 10000);
    return () => window.clearInterval(timer);
  }, [
    selectedHall,
    selectedSlotId,
    selectedPlanId,
    startDate,
    endMonth,
    activeHold,
    loadSeatMap,
  ]);

  useEffect(() => {
    if (
      !selectedHall ||
      !selectedSeatId ||
      !selectedSlotId ||
      !admissionType ||
      !startDate ||
      !endMonth
    ) {
      setPreview(null);
      setPreviewError('');
      return;
    }

    let cancelled = false;
    const fetchPreview = async () => {
      setLoadingPreview(true);
      setPreviewError('');
      try {
        const res = await apiFetch<{ success: boolean; summary: PreviewSummary }>(
          '/api/booking/preview',
          {
            method: 'POST',
            body: JSON.stringify({
              hallId: selectedHall.id,
              seatId: selectedSeatId,
              timeSlotId: selectedSlotId,
              planId: selectedPlanId || undefined,
              admissionType,
              startDate,
              endMonth,
              carryForwardDeposit,
            }),
          },
        );
        if (!cancelled) setPreview(res.summary);
      } catch (err) {
        if (!cancelled) {
          setPreview(null);
          setPreviewError(
            err instanceof Error
              ? err.message
              : 'Unable to calculate booking summary for this date.',
          );
        }
      } finally {
        if (!cancelled) setLoadingPreview(false);
      }
    };
    void fetchPreview();
    return () => {
      cancelled = true;
    };
  }, [
    selectedHall,
    selectedSeatId,
    selectedSlotId,
    selectedPlanId,
    admissionType,
    startDate,
    endMonth,
    carryForwardDeposit,
  ]);

  // Countdown timer for active hold
  useEffect(() => {
    if (!activeHold?.holdExpiresAt) return;
    const tick = () => {
      const diff = Math.max(
        0,
        Math.floor(
          (new Date(activeHold.holdExpiresAt).getTime() - Date.now()) / 1000,
        ),
      );
      setSecondsLeft(diff);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeHold]);

  const selectedSeatObj = useMemo(
    () => seatMap?.seats.find((s) => s.id === selectedSeatId) ?? null,
    [seatMap, selectedSeatId],
  );

  const handleSelectHall = (hall: HallCard) => {
    setSelectedHall(hall);
    setSelectedSeatId('');
    const defaultSlot = hall.timeSlots[0]?.id || '';
    setSelectedSlotId(defaultSlot);
    setError(null);
  };

  const endMonthOptions = useMemo(() => {
    const baseYm = startDate
      ? startDate.slice(0, 7)
      : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })
          .format(new Date())
          .slice(0, 7);
    const [yStr, mStr] = baseYm.split('-');
    const baseYear = Number(yStr);
    const baseMonthIdx = Number(mStr) - 1;
    const opts: Array<{ value: string; label: string }> = [];
    for (let i = 0; i < 18; i += 1) {
      const dt = new Date(Date.UTC(baseYear, baseMonthIdx + i, 1));
      const y = dt.getUTCFullYear();
      const m = dt.getUTCMonth() + 1;
      const val = `${y}-${String(m).padStart(2, '0')}`;
      const label = new Intl.DateTimeFormat('en-IN', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(dt);
      opts.push({ value: val, label });
    }
    return opts;
  }, [startDate]);

  const calculatedExpiryDate = useMemo(() => {
    if (!endMonth) return '';
    try {
      return getLastDayOfMonthIso(endMonth);
    } catch {
      return '';
    }
  }, [endMonth]);

  const handleCreateHold = async () => {
    if (
      !selectedHall ||
      !selectedSeatId ||
      !selectedSlotId ||
      !admissionType ||
      !startDate ||
      !endMonth
    ) {
      return;
    }
    setCreatingHold(true);
    setError(null);
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const res = await apiFetch<{ success: boolean; booking: HoldBooking }>(
        '/api/booking/hold',
        {
          method: 'POST',
          body: JSON.stringify({
            hallId: selectedHall.id,
            seatId: selectedSeatId,
            timeSlotId: selectedSlotId,
            planId: selectedPlanId || undefined,
            admissionType,
            startDate,
            endMonth,
            carryForwardDeposit,
            idempotencyKey,
          }),
        },
      );
      setActiveHold(res.booking);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not hold the selected seat. Please choose another seat.',
      );
      if (selectedHall) {
        void loadSeatMap(
          selectedHall.id,
          selectedSlotId,
          selectedPlanId,
          startDate,
          endMonth,
        );
      }
    } finally {
      setCreatingHold(false);
    }
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <DashboardLayout title="Book a Seat" navItems={STUDENT_NAV_ITEMS}>
      <div className="space-y-6">
        {/* Profile Eligibility Gate */}
        {!loading && !eligibility.profileComplete ? (
          <div className="rounded-[20px] border border-[#FDE68A] bg-[#FFFBEB] p-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-[#92400E]">
                      Please complete your profile, including identity verification, competitive examination preparation and educational information, before booking a seat.
                    </h2>
                    <span className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-bold text-[#92400E]">
                      {eligibility.completionPercentage}% Complete
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#B45309]">
                    Incomplete mandatory fields:{' '}
                    <span className="font-semibold">
                      {eligibility.missingFields.join(', ')}
                    </span>
                  </p>
                </div>
              </div>
              <Link
                to="/student/profile"
                className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#D97706] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#B45309]"
              >
                Complete My Profile
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {submitSuccess ? (
          <div className="rounded-[20px] border border-[#BBF7D0] bg-[#F0FDF4] p-6">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#15803D]" />
              <div>
                <h2 className="text-base font-bold text-[#166534]">
                  Payment Proof Submitted for Verification
                </h2>
                <p className="mt-1 text-sm text-[#15803D]">{submitSuccess}</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => navigate('/student/bookings')}
                    className="cursor-pointer rounded-xl bg-[#15803D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#166534]"
                  >
                    View My Bookings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveHold(null);
                      setSelectedHall(null);
                      setSubmitSuccess(null);
                      void loadHalls();
                    }}
                    className="cursor-pointer rounded-xl border border-[#BBF7D0] bg-white px-4 py-2.5 text-xs font-semibold text-[#166534]"
                  >
                    Back to Halls
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : activeHold && preview ? (
          /* Step 3: Checkout Hold & UPI Payment Proof Upload */
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E3EAF2] pb-4">
                  <div>
                    <p className="text-xs font-semibold text-[#477BC4]">
                      Booking Reference: {activeHold.bookingCode}
                    </p>
                    <h2 className="mt-0.5 text-lg font-bold text-[#29384C]">
                      Complete UPI Payment & Upload Proof
                    </h2>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                      secondsLeft > 0
                        ? 'bg-[#FEF3C7] text-[#92400E]'
                        : 'bg-[#FEE2E2] text-[#991B1B]'
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {secondsLeft > 0
                      ? `Seat held for ${formatTimer(secondsLeft)}`
                      : 'Hold expired (late upload allowed if seat still free)'}
                  </div>
                </div>

                <div className="mt-5">
                  <PaymentSubmissionPanel
                    bookingId={activeHold.id}
                    bookingCode={activeHold.bookingCode}
                    totalPayablePaise={
                      activeHold.totalPayablePaise ?? preview.totalPayablePaise
                    }
                    breakdown={{
                      baseFeePaise: preview.baseFeePaise,
                      extraDays: preview.extraDays,
                      extraDayRatePaise: preview.extraDayRatePaise,
                      extraChargesPaise: preview.extraChargesPaise,
                      depositPaise: preview.depositPaise,
                      discountPaise: preview.discountPaise,
                      admissionType: preview.admissionType,
                      depositVerificationStatus:
                        preview.depositVerificationStatus,
                    }}
                    upiId={preview.paymentSettings.upiId}
                    recipientName={preview.paymentSettings.recipientName}
                    qrUrl={preview.paymentSettings.qrUrl}
                    instructions={preview.paymentSettings.instructions}
                    onSuccess={(msg) => setSubmitSuccess(msg)}
                  />
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E3EAF2] pt-3">
                  <button
                    type="button"
                    onClick={() => navigate('/student/bookings')}
                    className="cursor-pointer rounded-xl border border-[#E3EAF2] bg-white px-4 py-2 text-xs font-semibold text-[#64748B] hover:bg-[#F4F8FF]"
                  >
                    Pay Later from My Bookings
                  </button>
                  {secondsLeft === 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveHold(null);
                        setPreview(null);
                      }}
                      className="cursor-pointer rounded-xl bg-[#477BC4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3A68A9]"
                    >
                      Start New Booking
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6 shadow-xs">
                <h3 className="text-sm font-bold text-[#29384C]">
                  Reservation Summary
                </h3>
                <dl className="mt-4 space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-[#64748B]">Study Hall</dt>
                    <dd className="font-semibold text-[#29384C]">
                      {activeHold.hall.name}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#64748B]">Seat Number</dt>
                    <dd className="font-semibold text-[#477BC4]">
                      {activeHold.seat.seatNumber}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#64748B]">Time Slot</dt>
                    <dd className="font-semibold text-[#29384C]">
                      {activeHold.timeSlot.name}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#64748B]">Membership Start Date</dt>
                    <dd className="text-right font-semibold text-[#29384C]">
                      {formatCalendarDateIn(preview.startDate)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#64748B]">Valid Period</dt>
                    <dd className="text-right font-semibold text-[#29384C]">
                      {formatCalendarDateIn(preview.startDate)} to{' '}
                      {formatCalendarDateIn(preview.endDate)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#64748B]">Membership Plan</dt>
                    <dd className="text-right font-semibold text-[#29384C]">
                      {preview.planName}
                    </dd>
                  </div>
                  <div className="border-t border-[#E3EAF2] pt-2.5 flex justify-between gap-3">
                    <dt className="text-[#64748B]">Membership Fee</dt>
                    <dd className="font-semibold text-[#29384C]">
                      {formatInr(preview.baseFeePaise)}
                    </dd>
                  </div>
                  {preview.extraDays > 0 ? (
                    <div className="space-y-1.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-2.5 text-xs">
                      <div className="flex justify-between gap-2 text-[#92400E]">
                        <dt>Extra Days</dt>
                        <dd className="font-semibold">{preview.extraDays}</dd>
                      </div>
                      <div className="flex justify-between gap-2 text-[#92400E]">
                        <dt>Extra Daily Rate</dt>
                        <dd className="font-semibold">
                          {formatInr(preview.extraDayRatePaise)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2 border-t border-[#FDE68A]/70 pt-1.5 font-semibold text-[#92400E]">
                        <dt>
                          Extra Days Charge ({preview.extraDays} ×{' '}
                          {formatInr(preview.extraDayRatePaise)})
                        </dt>
                        <dd>{formatInr(preview.extraChargesPaise)}</dd>
                      </div>
                    </div>
                  ) : null}
                  {preview.admissionType === 'OLD_ADMISSION' ? (
                    <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-2.5 text-[11px] font-medium text-[#1E40AF]">
                      Refundable deposit already paid — subject to admin
                      verification.
                    </div>
                  ) : preview.depositPaise > 0 ? (
                    <div className="flex justify-between gap-3">
                      <dt className="text-[#64748B]">Refundable Deposit</dt>
                      <dd className="font-semibold text-[#29384C]">
                        {formatInr(preview.depositPaise)}
                      </dd>
                    </div>
                  ) : null}
                  {preview.discountPaise > 0 ? (
                    <div className="flex justify-between gap-3 text-[#15803D]">
                      <dt>Discount</dt>
                      <dd className="font-semibold">
                        -{formatInr(preview.discountPaise)}
                      </dd>
                    </div>
                  ) : null}
                  <div className="border-t border-[#E3EAF2] pt-2.5 flex justify-between gap-3 text-sm font-bold text-[#29384C]">
                    <dt>Total Payable</dt>
                    <dd className="text-[#477BC4]">
                      {formatInr(preview.totalPayablePaise)}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        ) : selectedHall ? (
          /* Step 2: BookMyShow-style Interactive Seat Map + Plan Selection */
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedHall(null);
                  setSelectedSeatId('');
                  setPreview(null);
                }}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#29384C] hover:bg-[#F4F8FF]"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Study Halls
              </button>

              <button
                type="button"
                onClick={() =>
                  void loadSeatMap(
                    selectedHall.id,
                    selectedSlotId,
                    selectedPlanId,
                    startDate,
                    endMonth,
                  )
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#477BC4] hover:bg-[#F4F8FF]"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingSeats ? 'animate-spin' : ''}`}
                />
                Refresh Availability
              </button>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Seat Map Canvas */}
              <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-xs lg:col-span-8">
                <div className="mb-4 border-b border-[#E3EAF2] pb-3">
                  <p className="text-xs font-semibold text-[#477BC4]">
                    {selectedHall.code}
                  </p>
                  <h2 className="text-lg font-bold text-[#29384C]">
                    {selectedHall.name} — Interactive Cabin Floor Plan
                  </h2>
                </div>

                <HallFloorPlan
                  hallCode={selectedHall.code}
                  seats={seatMap?.seats ?? []}
                  selectedSeatId={selectedSeatId}
                  onSelectSeat={(seat) => setSelectedSeatId(seat.id)}
                  aisleAfterCols={seatMap?.hall.seatLayout?.aisleAfterCols ?? []}
                  entranceLabel={
                    seatMap?.hall.seatLayout?.entranceLabel || 'Main Entrance'
                  }
                />
              </div>

              {/* Right Panel: Plan, Slot, Date & Pricing Summary */}
              <div className="space-y-4 lg:col-span-4">
                <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-xs">
                  <h3 className="text-sm font-bold text-[#29384C]">
                    Configure Your Booking
                  </h3>

                  <div className="mt-4 space-y-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#29384C]">
                        Selected Cabin / Seat
                      </label>
                      <div className="rounded-xl border border-[#E3EAF2] bg-[#F4F8FF]/60 px-3.5 py-2.5 text-sm font-semibold text-[#29384C]">
                        {selectedSeatObj
                          ? `${selectedSeatObj.seatNumber} (${selectedHall.name})`
                          : 'Click an available green seat on the map'}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#29384C]">
                        Study Time Slot
                      </label>
                      <CustomSelect
                        value={selectedSlotId}
                        onChange={setSelectedSlotId}
                        options={selectedHall.timeSlots.map((t) => ({
                          value: t.id,
                          label: `${t.name} (${t.startTime}–${t.endTime})`,
                          icon: Clock,
                        }))}
                        placeholder="Select time slot"
                      />
                    </div>

                    <div>
                      <p className="mb-1.5 block text-xs font-semibold text-[#29384C]">
                        Admission Type <span className="text-[#DC2626]">*</span>
                      </p>
                      <div className="grid gap-2.5">
                        <button
                          type="button"
                          onClick={() => setAdmissionType('OLD_ADMISSION')}
                          className={`cursor-pointer rounded-xl border p-3 text-left transition-all ${
                            admissionType === 'OLD_ADMISSION'
                              ? 'border-[#477BC4] bg-[#EFF6FF] ring-2 ring-[#477BC4]/25'
                              : 'border-[#E3EAF2] bg-white hover:bg-[#F4F8FF]/60'
                          }`}
                        >
                          <p className="text-xs font-bold text-[#29384C]">
                            Old Admission
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#64748B]">
                            I am an existing student and have already paid my
                            refundable deposit.
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdmissionType('NEW_ADMISSION')}
                          className={`cursor-pointer rounded-xl border p-3 text-left transition-all ${
                            admissionType === 'NEW_ADMISSION'
                              ? 'border-[#477BC4] bg-[#EFF6FF] ring-2 ring-[#477BC4]/25'
                              : 'border-[#E3EAF2] bg-white hover:bg-[#F4F8FF]/60'
                          }`}
                        >
                          <p className="text-xs font-bold text-[#29384C]">
                            New Admission
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#64748B]">
                            I am a new student applying for admission.
                          </p>
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="membership-start-date"
                        className="mb-1.5 block text-xs font-semibold text-[#29384C]"
                      >
                        Membership Start Date
                      </label>
                      <div className="relative">
                        <Calendar className="pointer-events-none absolute top-1/2 left-3.5 z-10 h-4 w-4 -translate-y-1/2 text-[#477BC4]" />
                        {!startDate ? (
                          <span className="pointer-events-none absolute inset-y-0 left-10 right-9 flex items-center truncate text-sm text-[#64748B]">
                            Select membership start date
                          </span>
                        ) : null}
                        <input
                          id="membership-start-date"
                          type="date"
                          value={startDate}
                          onChange={(e) => {
                            const nextStart = e.target.value;
                            setStartDate(nextStart);
                            if (
                              nextStart &&
                              endMonth &&
                              endMonth < nextStart.slice(0, 7)
                            ) {
                              setEndMonth(nextStart.slice(0, 7));
                            }
                          }}
                          placeholder="Select membership start date"
                          className={`w-full rounded-xl border border-[#E3EAF2] bg-white py-2.5 pr-3.5 pl-10 text-sm outline-none focus:border-[#477BC4] ${
                            startDate
                              ? 'text-[#29384C]'
                              : 'text-transparent [&::-webkit-datetime-edit]:text-transparent'
                          }`}
                        />
                      </div>
                      {startDate ? (
                        <p className="mt-1 text-[11px] font-medium text-[#64748B]">
                          Selected:{' '}
                          {startDate.split('-').reverse().join('/')}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        id="membership-end-month-label"
                        htmlFor="membership-end-month"
                        className="mb-1.5 block text-xs font-semibold text-[#29384C]"
                      >
                        Membership End Month
                      </label>
                      {plans.length === 0 ? (
                        <p className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
                          Monthly fee configuration is not available yet.
                        </p>
                      ) : (
                        <CustomSelect
                          id="membership-end-month"
                          labelId="membership-end-month-label"
                          value={endMonth}
                          onChange={setEndMonth}
                          options={endMonthOptions}
                          placeholder="Select end month"
                        />
                      )}
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#29384C]">
                        Automatically Calculated Membership Expiry Date
                      </label>
                      <div className="rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-semibold text-[#29384C]">
                        {calculatedExpiryDate
                          ? formatCalendarDateIn(calculatedExpiryDate)
                          : 'Select Membership End Month'}
                      </div>
                    </div>

                    {isRenewMode ? (
                      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#29384C]">
                        <input
                          type="checkbox"
                          checked={carryForwardDeposit}
                          onChange={(e) =>
                            setCarryForwardDeposit(e.target.checked)
                          }
                          className="h-4 w-4 rounded border-[#CBD5E1] text-[#477BC4]"
                        />
                        Carry forward existing refundable security deposit
                      </label>
                    ) : null}
                  </div>

                  {/* Dynamic Backend Price Breakdown */}
                  {loadingPreview ? (
                    <div className="mt-5 flex items-center gap-2 text-xs text-[#64748B]">
                      <Loader2 className="h-4 w-4 animate-spin text-[#477BC4]" />
                      Calculating exact fee...
                    </div>
                  ) : previewError ? (
                    <div className="mt-5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs font-medium text-[#991B1B]">
                      {previewError}
                    </div>
                  ) : preview ? (
                    <div className="mt-5 space-y-2 border-t border-[#E3EAF2] pt-4 text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="text-[#64748B]">
                          Membership Start Date
                        </span>
                        <span className="text-right font-semibold text-[#29384C]">
                          {formatCalendarDateIn(preview.startDate)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[#64748B]">
                          Membership Expiry Date
                        </span>
                        <span className="text-right font-semibold text-[#29384C]">
                          {formatCalendarDateIn(preview.endDate)}
                        </span>
                      </div>
                      {preview.totalDays ? (
                        <div className="flex justify-between gap-2">
                          <span className="text-[#64748B]">
                            Total Membership Duration
                          </span>
                          <span className="text-right font-semibold text-[#29384C]">
                            {preview.totalDays} days
                          </span>
                        </div>
                      ) : null}

                      {preview.monthBreakdown &&
                      preview.monthBreakdown.length > 0 ? (
                        <div className="space-y-1.5 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-2.5">
                          <p className="text-[11px] font-bold text-[#29384C]">
                            Month-Wise Membership Charges
                          </p>
                          {preview.monthBreakdown.map((m) => (
                            <div
                              key={m.month}
                              className="flex justify-between gap-2 text-[11px]"
                            >
                              <span className="text-[#64748B]">
                                {m.label}{' '}
                                {m.type === 'PARTIAL'
                                  ? `(${m.days} days × ${formatInr(preview.extraDayRatePaise)})`
                                  : '(Full Month)'}
                              </span>
                              <span className="font-semibold text-[#29384C]">
                                {formatInr(m.amountPaise)}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : null}

                      {preview.extraDays > 0 ? (
                        <div className="flex justify-between gap-2 text-[#92400E]">
                          <span>
                            Partial Month ({preview.extraDays} days ×{' '}
                            {formatInr(preview.extraDayRatePaise)})
                          </span>
                          <span className="font-semibold">
                            {formatInr(preview.extraChargesPaise)}
                          </span>
                        </div>
                      ) : null}
                      {(preview.fullMonths ?? 0) > 0 ? (
                        <div className="flex justify-between gap-2">
                          <span className="text-[#64748B]">
                            Full Calendar Months ({preview.fullMonths})
                          </span>
                          <span className="font-semibold text-[#29384C]">
                            {formatInr(preview.baseFeePaise)}
                          </span>
                        </div>
                      ) : null}
                      <div className="flex justify-between gap-2 border-t border-[#E3EAF2] pt-2">
                        <span className="text-[#64748B]">
                          Total Membership Fee
                        </span>
                        <span className="font-semibold text-[#29384C]">
                          {formatInr(
                            preview.totalMembershipFeePaise ??
                              preview.baseFeePaise + preview.extraChargesPaise,
                          )}
                        </span>
                      </div>
                      {preview.admissionType === 'OLD_ADMISSION' ? (
                        <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-2.5 text-[11px] font-medium text-[#1E40AF]">
                          Refundable deposit already paid — subject to admin
                          verification.
                        </div>
                      ) : preview.depositPaise > 0 ? (
                        <div className="flex justify-between gap-2">
                          <span className="text-[#64748B]">
                            Refundable Deposit
                          </span>
                          <span className="font-semibold text-[#29384C]">
                            {formatInr(preview.depositPaise)}
                          </span>
                        </div>
                      ) : null}
                      {preview.carryForwardAppliedPaise > 0 ? (
                        <div className="flex justify-between gap-2 text-[#15803D]">
                          <span>Deposit Carried Forward</span>
                          <span>
                            -{formatInr(preview.carryForwardAppliedPaise)}
                          </span>
                        </div>
                      ) : null}
                      {preview.discountPaise > 0 ? (
                        <div className="flex justify-between gap-2 text-[#15803D]">
                          <span>Plan Discount</span>
                          <span>-{formatInr(preview.discountPaise)}</span>
                        </div>
                      ) : null}
                      <div className="flex justify-between gap-2 border-t border-[#E3EAF2] pt-2 text-sm font-bold text-[#29384C]">
                        <span>Total Payable</span>
                        <span className="text-[#477BC4]">
                          {formatInr(preview.totalPayablePaise)}
                        </span>
                      </div>
                    </div>
                  ) : null}

                  <button
                    type="button"
                    disabled={
                      !eligibility.profileComplete ||
                      !selectedSeatId ||
                      !selectedSlotId ||
                      !admissionType ||
                      !startDate ||
                      !endMonth ||
                      !preview ||
                      creatingHold
                    }
                    onClick={handleCreateHold}
                    className="mt-5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#3A68A9] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {creatingHold ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CreditCard className="h-4 w-4" />
                    )}
                    Proceed to Payment Checkout
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Step 1: Study Hall Selection Cards */
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {loading ? (
              <div className="col-span-full flex items-center justify-center py-16 text-sm text-[#64748B]">
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#477BC4]" />
                Loading study halls...
              </div>
            ) : (
              halls.map((hall) => (
                <div
                  key={hall.id}
                  className="flex flex-col overflow-hidden rounded-[22px] border border-[#E3EAF2] bg-[#FFFFFF] shadow-xs transition-all hover:shadow-md"
                >
                  <div className="relative h-44 bg-[#F4F8FF]">
                    {hall.photoUrl ? (
                      <img
                        src={hall.photoUrl}
                        alt={hall.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#94A3B8]">
                        <Armchair className="h-10 w-10" />
                      </div>
                    )}
                    <div className="absolute top-3 left-3 rounded-lg bg-[#FFFFFF]/95 px-2.5 py-1 text-[11px] font-bold text-[#29384C] shadow-xs">
                      {hall.code}
                    </div>
                    <div className="absolute top-3 right-3 rounded-lg bg-[#FFFFFF]/95 px-2.5 py-1 text-[11px] font-semibold text-[#477BC4] shadow-xs">
                      {hall.genderEligibility === 'BOYS_AND_GIRLS'
                        ? 'Boys & Girls'
                        : hall.genderEligibility === 'BOYS_ONLY'
                          ? 'Boys Only'
                          : 'Girls Only'}
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-base font-bold text-[#29384C]">
                        {hall.name}
                      </h2>
                      {hall.startingPricePaise ? (
                        <span className="shrink-0 text-xs font-bold text-[#477BC4]">
                          From {formatInr(hall.startingPricePaise)}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                      {hall.description}
                    </p>

                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-[#E3EAF2] bg-[#F4F8FF]/60 p-3 text-center">
                      <div>
                        <p className="text-[10px] font-medium text-[#64748B]">
                          Available
                        </p>
                        <p className="text-sm font-bold text-[#15803D]">
                          {hall.availableSeats}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-medium text-[#64748B]">
                          Booked
                        </p>
                        <p className="text-sm font-bold text-[#991B1B]">
                          {hall.bookedSeats}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-medium text-[#64748B]">
                          Total Seats
                        </p>
                        <p className="text-sm font-bold text-[#29384C]">
                          {hall.totalCapacity}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-1.5 text-[11px] text-[#64748B]">
                      <Clock className="h-3.5 w-3.5 text-[#477BC4]" />
                      <span>{hall.openingHours}</span>
                    </div>

                    {hall.facilities.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {hall.facilities.slice(0, 6).map((f) => (
                          <span
                            key={f.id}
                            className="rounded-md border border-[#E3EAF2] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-medium text-[#475569]"
                          >
                            {f.name}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    <div className="mt-auto pt-5">
                      {!hall.eligible ? (
                        <div className="flex items-start gap-2 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-3 text-[11px] text-[#64748B]">
                          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                          <span>
                            {hall.eligibilityReason ||
                              'Restricted based on gender eligibility.'}
                          </span>
                        </div>
                      ) : hall.isUnderMaintenance ? (
                        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-center text-xs font-medium text-[#92400E]">
                          Under Maintenance
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSelectHall(hall)}
                          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#3A68A9]"
                        >
                          <Users className="h-4 w-4" />
                          Select Hall & Choose Seat
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
