import { useCallback, useEffect, useState } from 'react';
import { Calendar, AlertTriangle, ArrowLeft, Clock, Loader2, RefreshCw } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { CustomSelect } from '../../components/CustomSelect';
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

interface RenewalPlan {
  id: string;
  name: string;
  description: string | null;
  durationValue: number;
  durationUnit: string;
  baseFeePaise: number;
}

interface RenewalContextResponse {
  success: boolean;
  membership: {
    id: string;
    startDate: string;
    endDate: string;
    depositPaise: number;
    isExpired: boolean;
    defaultStartDate: string;
    currentSeatAvailable: boolean;
    alternateSeats: Array<{ id: string; seatNumber: string }>;
    hall: { id: string; name: string; code: string };
    seat: { id: string; seatNumber: string };
    plan: { id: string; name: string };
    timeSlot: { id: string; name: string };
  } | null;
  plans: RenewalPlan[];
  pendingRenewal: {
    id: string;
    bookingCode: string;
    bookingStatus: string;
    totalPayablePaise: number;
    startDate: string;
    endDate: string;
    hall: { name: string };
    seat: { seatNumber: string };
    plan: { name: string };
  } | null;
  paymentSettings: {
    recipientName: string;
    upiId: string;
    instructions: string;
    qrUrl: string | null;
  };
}

interface PreviewSummary {
  startDate: string;
  endDate: string;
  endMonth?: string;
  planName: string;
  baseFeePaise: number;
  extraDays?: number;
  extraDayRatePaise?: number;
  extraChargesPaise?: number;
  fullMonths?: number;
  monthlyFeePaise?: number;
  totalMembershipFeePaise?: number;
  monthBreakdown?: MonthChargeLine[];
  depositPaise: number;
  carryForwardAppliedPaise: number;
  discountPaise: number;
  totalPayablePaise: number;
}

function buildRenewalEndMonthOptions(startDateIso: string, count = 18) {
  const [yStr, mStr] = startDateIso.slice(0, 7).split('-');
  const startYear = Number(yStr);
  const startMonth = Number(mStr);
  if (!startYear || !startMonth) return [];

  const fmt = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  });
  const options: Array<{ value: string; label: string }> = [];
  for (let i = 0; i < count; i++) {
    const dt = new Date(Date.UTC(startYear, startMonth - 1 + i, 1));
    const ym = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
    options.push({ value: ym, label: fmt.format(dt) });
  }
  return options;
}

export default function RenewMembershipPage() {
  const navigate = useNavigate();
  const [ctx, setCtx] = useState<RenewalContextResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [selectedEndMonth, setSelectedEndMonth] = useState('');
  const [selectedSeatId, setSelectedSeatId] = useState('');
  const [preview, setPreview] = useState<PreviewSummary | null>(null);

  const [activeBookingId, setActiveBookingId] = useState<string | null>(null);
  const [activeBookingCode, setActiveBookingCode] = useState<string | null>(
    null,
  );
  const [payablePaise, setPayablePaise] = useState(0);
  const [creating, setCreating] = useState(false);
  const [submittedDone, setSubmittedDone] = useState(false);

  const loadContext = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<RenewalContextResponse>(
        '/api/booking/renewal-context',
      );
      setCtx(res);
      if (res.plans.length > 0 && !selectedPlanId) {
        setSelectedPlanId(res.plans[0].id);
      }
      if (res.membership) {
        const defaultYm = res.membership.defaultStartDate.slice(0, 7);
        setSelectedEndMonth((prev) => (prev && prev >= defaultYm ? prev : defaultYm));
        if (res.membership.currentSeatAvailable) {
          setSelectedSeatId(res.membership.seat.id);
        } else if (res.membership.alternateSeats[0]) {
          setSelectedSeatId(res.membership.alternateSeats[0].id);
        }
      }
      if (
        res.pendingRenewal &&
        res.pendingRenewal.bookingStatus === 'CHECKOUT_HOLD'
      ) {
        setActiveBookingId(res.pendingRenewal.id);
        setActiveBookingCode(res.pendingRenewal.bookingCode);
        setPayablePaise(res.pendingRenewal.totalPayablePaise);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load renewal options.',
      );
    } finally {
      setLoading(false);
    }
  }, [selectedPlanId]);

  useEffect(() => {
    void loadContext();
  }, [loadContext]);

  useEffect(() => {
    if (!ctx?.membership || !selectedEndMonth) return;
    let cancelled = false;
    void apiFetch<{ success: boolean; summary: PreviewSummary }>(
      '/api/booking/renew/preview',
      {
        method: 'POST',
        body: JSON.stringify({
          membershipId: ctx.membership.id,
          endMonth: selectedEndMonth,
          planId: selectedPlanId || undefined,
        }),
      },
    )
      .then((res) => {
        if (!cancelled) setPreview(res.summary);
      })
      .catch(() => {
        if (!cancelled) setPreview(null);
      });
    return () => {
      cancelled = true;
    };
  }, [ctx?.membership, selectedEndMonth, selectedPlanId]);

  const handleInitiateRenewal = async () => {
    if (!ctx?.membership || !selectedEndMonth || !selectedSeatId) return;
    setCreating(true);
    setError(null);
    try {
      const res = await apiFetch<{
        success: boolean;
        booking: {
          id: string;
          bookingCode: string;
          totalPayablePaise: number;
        };
      }>('/api/booking/renew', {
        method: 'POST',
        body: JSON.stringify({
          membershipId: ctx.membership.id,
          endMonth: selectedEndMonth,
          planId: selectedPlanId || undefined,
          seatId: selectedSeatId,
        }),
      });
      setActiveBookingId(res.booking.id);
      setActiveBookingCode(res.booking.bookingCode);
      setPayablePaise(res.booking.totalPayablePaise);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not start renewal.',
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <DashboardLayout title="Renew Membership" navItems={STUDENT_NAV_ITEMS}>
      <div className="space-y-6">
        <Link
          to="/student/membership"
          className="inline-flex items-center gap-2 rounded-xl border border-[#E3EAF2] bg-white px-3.5 py-2 text-xs font-semibold text-[#29384C] hover:bg-[#F4F8FF]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Membership
        </Link>

        {error ? (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="flex items-center justify-center py-16 text-sm text-[#64748B]">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#477BC4]" />
            Loading renewal details...
          </div>
        ) : !ctx?.membership ? (
          <div className="rounded-[20px] border border-[#E3EAF2] bg-white p-8 text-center">
            <p className="text-sm font-semibold text-[#29384C]">
              No previous membership found to renew.
            </p>
            <Link
              to="/student/book-seat"
              className="mt-4 inline-flex rounded-xl bg-[#477BC4] px-4 py-2 text-xs font-semibold text-white"
            >
              Book a New Seat
            </Link>
          </div>
        ) : submittedDone ||
          (ctx.pendingRenewal &&
            ctx.pendingRenewal.bookingStatus === 'PAYMENT_UNDER_REVIEW') ? (
          <div className="rounded-[20px] border border-[#BFDBFE] bg-[#E8F1FC] p-6">
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-6 w-6 shrink-0 text-[#477BC4]" />
              <div>
                <h2 className="text-base font-bold text-[#1E4E8C]">
                  Renewal Pending — Awaiting Payment Verification
                </h2>
                <p className="mt-1 text-xs text-[#29384C]">
                  Your renewal payment proof has been submitted. Your membership
                  will be extended automatically once the administrator verifies
                  your payment.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/student/membership')}
                  className="mt-4 cursor-pointer rounded-xl bg-[#477BC4] px-4 py-2 text-xs font-semibold text-white"
                >
                  Return to My Membership
                </button>
              </div>
            </div>
          </div>
        ) : activeBookingId ? (
          /* Step 2: UPI / Cash Payment & Proof Upload */
          <div className="rounded-[20px] border border-[#E3EAF2] bg-white p-6 shadow-xs">
            <h2 className="mb-4 text-base font-bold text-[#29384C]">
              Complete Renewal Payment ({activeBookingCode})
            </h2>
            <PaymentSubmissionPanel
              bookingId={activeBookingId}
              bookingCode={activeBookingCode ?? undefined}
              totalPayablePaise={payablePaise}
              upiId={ctx.paymentSettings.upiId}
              recipientName={ctx.paymentSettings.recipientName}
              qrUrl={ctx.paymentSettings.qrUrl}
              instructions={ctx.paymentSettings.instructions}
              submitLabel="Submit Renewal Payment Proof"
              onSuccess={() => setSubmittedDone(true)}
            />
          </div>
        ) : (
          /* Step 1: Plan & Seat Retention Selection */
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 rounded-[20px] border border-[#E3EAF2] bg-white p-6 shadow-xs lg:col-span-7">
              <h2 className="text-base font-bold text-[#29384C]">
                Current Hall, Cabin &amp; Plan
              </h2>
              <div className="grid gap-3 rounded-xl border border-[#E3EAF2] bg-[#F4F8FF]/60 p-4 text-xs sm:grid-cols-2">
                <div>
                  <p className="text-[#64748B]">Assigned Hall &amp; Cabin</p>
                  <p className="mt-0.5 font-bold text-[#29384C]">
                    {ctx.membership.hall.name} — Seat{' '}
                    {ctx.membership.seat.seatNumber}
                  </p>
                </div>
                <div>
                  <p className="text-[#64748B]">Existing Plan &amp; Expiry</p>
                  <p className="mt-0.5 font-bold text-[#29384C]">
                    {ctx.membership.plan.name} (ends{' '}
                    {ctx.membership.endDate.slice(0, 10)})
                  </p>
                </div>
              </div>

              {!ctx.membership.currentSeatAvailable ? (
                <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs">
                  <div className="flex items-start gap-2 text-[#92400E]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Your previous cabin ({ctx.membership.seat.seatNumber}) is
                      already reserved for the renewal period. Please select an
                      available cabin below:
                    </span>
                  </div>
                  <div className="mt-3">
                    <CustomSelect
                      compact
                      value={selectedSeatId}
                      onChange={setSelectedSeatId}
                      options={ctx.membership.alternateSeats.map((s) => ({
                        value: s.id,
                        label: `Cabin ${s.seatNumber}`,
                      }))}
                      placeholder="Select available cabin"
                    />
                  </div>
                </div>
              ) : null}

              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#29384C]">
                    Renewal Start Date
                  </label>
                  <div className="flex items-center gap-2 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-semibold text-[#29384C]">
                    <Calendar className="h-4 w-4 text-[#477BC4]" />
                    <span>{formatCalendarDateIn(ctx.membership.defaultStartDate)}</span>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#29384C]">
                    Membership End Month <span className="text-[#DC2626]">*</span>
                  </label>
                  <CustomSelect
                    id="renewal-end-month"
                    value={selectedEndMonth}
                    onChange={setSelectedEndMonth}
                    options={buildRenewalEndMonthOptions(
                      ctx.membership.defaultStartDate,
                    )}
                    placeholder="Select membership end month"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#29384C]">
                    Automatically Calculated Membership Expiry Date
                  </label>
                  <div className="flex items-center justify-between rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2.5 text-xs">
                    <span className="font-bold text-[#1E4E8C]">
                      {selectedEndMonth
                        ? formatCalendarDateIn(
                            getLastDayOfMonthIso(selectedEndMonth),
                          )
                        : 'Select end month'}
                    </span>
                    <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-[#477BC4]">
                      Last day of month
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-[20px] border border-[#E3EAF2] bg-white p-6 shadow-xs lg:col-span-5">
              <h3 className="text-sm font-bold text-[#29384C]">
                Renewal Summary
              </h3>
              {preview ? (
                <dl className="mt-4 space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-[#64748B]">New Start Date</dt>
                    <dd className="font-semibold text-[#29384C]">
                      {formatCalendarDateIn(preview.startDate)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#64748B]">New Expiry Date</dt>
                    <dd className="font-semibold text-[#29384C]">
                      {formatCalendarDateIn(preview.endDate)}
                    </dd>
                  </div>
                  {preview.monthBreakdown && preview.monthBreakdown.length > 0 ? (
                    <div className="space-y-1.5 rounded-xl border border-[#E3EAF2] bg-[#F8FAFC] p-3">
                      <p className="text-[11px] font-bold text-[#29384C]">
                        Month-wise Breakdown
                      </p>
                      {preview.monthBreakdown.map((line) => (
                        <div
                          key={line.month}
                          className="flex items-center justify-between text-[11px]"
                        >
                          <span className="text-[#64748B]">
                            {line.label}{' '}
                            {line.type === 'PARTIAL'
                              ? `(${line.days} days × ${formatInr(preview.extraDayRatePaise ?? 2333)}/day)`
                              : '(Full Month)'}
                          </span>
                          <span className="font-semibold text-[#29384C]">
                            {formatInr(line.amountPaise)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  <div className="flex justify-between border-t border-[#E3EAF2] pt-2.5">
                    <dt className="text-[#64748B]">Total Membership Fee</dt>
                    <dd className="font-semibold text-[#29384C]">
                      {formatInr(
                        preview.totalMembershipFeePaise ??
                          preview.baseFeePaise + (preview.extraChargesPaise ?? 0),
                      )}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#64748B]">
                      Existing Deposit Carried Forward
                    </dt>
                    <dd className="font-semibold text-[#15803D]">
                      {formatInr(preview.carryForwardAppliedPaise)}
                    </dd>
                  </div>
                  {preview.depositPaise > 0 ? (
                    <div className="flex justify-between">
                      <dt className="text-[#64748B]">
                        Additional Deposit Required
                      </dt>
                      <dd className="font-semibold text-[#29384C]">
                        {formatInr(preview.depositPaise)}
                      </dd>
                    </div>
                  ) : null}
                  <div className="flex justify-between border-t border-[#E3EAF2] pt-2.5 text-sm font-bold text-[#29384C]">
                    <dt>Total Payable</dt>
                    <dd className="text-[#477BC4]">
                      {formatInr(preview.totalPayablePaise)}
                    </dd>
                  </div>
                </dl>
              ) : null}

              <button
                type="button"
                disabled={creating || !selectedEndMonth || !selectedSeatId}
                onClick={() => void handleInitiateRenewal()}
                className="mt-6 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-4 py-3 text-sm font-semibold text-white hover:bg-[#3A68A9] disabled:opacity-50"
              >
                {creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Proceed to Renewal Payment
              </button>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
