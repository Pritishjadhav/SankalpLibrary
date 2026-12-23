import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { CustomSelect } from '../../components/CustomSelect';
import { PaymentSubmissionPanel } from '../../components/PaymentSubmissionPanel';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { apiFetch } from '../../services/apiClient';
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
  planName: string;
  baseFeePaise: number;
  depositPaise: number;
  carryForwardAppliedPaise: number;
  discountPaise: number;
  totalPayablePaise: number;
}

function fmtInr(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN')}`;
}

export default function RenewMembershipPage() {
  const navigate = useNavigate();
  const [ctx, setCtx] = useState<RenewalContextResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedPlanId, setSelectedPlanId] = useState('');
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
    if (!ctx?.membership || !selectedPlanId) return;
    let cancelled = false;
    void apiFetch<{ success: boolean; summary: PreviewSummary }>(
      '/api/booking/renew/preview',
      {
        method: 'POST',
        body: JSON.stringify({
          membershipId: ctx.membership.id,
          planId: selectedPlanId,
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
  }, [ctx?.membership, selectedPlanId]);

  const handleInitiateRenewal = async () => {
    if (!ctx?.membership || !selectedPlanId || !selectedSeatId) return;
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
          planId: selectedPlanId,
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

              <div>
                <label className="mb-2 block text-xs font-semibold text-[#29384C]">
                  Select Renewal Membership Plan
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  {ctx.plans.map((p) => {
                    const active = selectedPlanId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPlanId(p.id)}
                        className={`cursor-pointer rounded-xl border p-4 text-left transition-all ${
                          active
                            ? 'border-[#477BC4] bg-[#E8F1FC]/70 ring-2 ring-[#477BC4]/20'
                            : 'border-[#E3EAF2] bg-white hover:bg-[#F4F8FF]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-[#29384C]">
                            {p.name}
                          </span>
                          <span className="text-sm font-bold text-[#477BC4]">
                            {fmtInr(p.baseFeePaise)}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#64748B]">
                          {p.durationValue} {p.durationUnit.toLowerCase()}
                        </p>
                      </button>
                    );
                  })}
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
                      {preview.startDate}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#64748B]">New Expiry Date</dt>
                    <dd className="font-semibold text-[#29384C]">
                      {preview.endDate}
                    </dd>
                  </div>
                  <div className="flex justify-between border-t border-[#E3EAF2] pt-2.5">
                    <dt className="text-[#64748B]">Membership Fee</dt>
                    <dd className="font-semibold text-[#29384C]">
                      {fmtInr(preview.baseFeePaise)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#64748B]">
                      Existing Deposit Carried Forward
                    </dt>
                    <dd className="font-semibold text-[#15803D]">
                      {fmtInr(preview.carryForwardAppliedPaise)}
                    </dd>
                  </div>
                  {preview.depositPaise > 0 ? (
                    <div className="flex justify-between">
                      <dt className="text-[#64748B]">
                        Additional Deposit Required
                      </dt>
                      <dd className="font-semibold text-[#29384C]">
                        {fmtInr(preview.depositPaise)}
                      </dd>
                    </div>
                  ) : null}
                  <div className="flex justify-between border-t border-[#E3EAF2] pt-2.5 text-sm font-bold text-[#29384C]">
                    <dt>Total Payable</dt>
                    <dd className="text-[#477BC4]">
                      {fmtInr(preview.totalPayablePaise)}
                    </dd>
                  </div>
                </dl>
              ) : null}

              <button
                type="button"
                disabled={creating || !selectedPlanId || !selectedSeatId}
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
