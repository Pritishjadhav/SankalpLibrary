import { useEffect, useState } from 'react';
import { AlertTriangle, Award, Clock, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  computeCalendarCountdown,
  computeMembershipProgress,
  formatIstDateTime,
} from '../utils/countdown';

export interface CountdownMembershipData {
  id: string;
  startDate: string;
  endDate: string;
  startAtIso: string;
  expiresAtIso: string;
  status: string;
  computedStatus: string;
  depositPaise: number;
  hasPendingRenewal: boolean;
  hall: { name: string; code: string };
  seat: { seatNumber: string };
  timeSlot: { name: string; startTime: string; endTime: string };
  plan: { name: string; durationValue: number; durationUnit: string };
}

function getStatusBadge(status: string, isExpired: boolean) {
  if (status === 'RENEWAL_PENDING') {
    return {
      label: 'Renewal Pending',
      classes: 'border-[#BFDBFE] bg-[#E8F1FC] text-[#1E4E8C]',
    };
  }
  if (isExpired || status === 'EXPIRED') {
    return {
      label: 'Expired',
      classes: 'border-[#FECACA] bg-[#FFF1F2] text-[#9F1239]',
    };
  }
  if (status === 'EXPIRING_TODAY') {
    return {
      label: 'Expiring Today',
      classes: 'border-[#FED7AA] bg-[#FFF7ED] text-[#C2410C]',
    };
  }
  if (status === 'EXPIRING_SOON') {
    return {
      label: 'Expiring Soon',
      classes: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
    };
  }
  return {
    label: 'Active',
    classes: 'border-[#BBF7D0] bg-[#F2FBF6] text-[#1B5E3A]',
  };
}

export function MembershipCountdownCard({
  membership,
  serverOffsetMs,
  compact = false,
}: {
  membership: CountdownMembershipData;
  serverOffsetMs: number;
  compact?: boolean;
}) {
  const [tick, setTick] = useState(() =>
    computeCalendarCountdown(membership.expiresAtIso, serverOffsetMs),
  );
  const [progress, setProgress] = useState(() =>
    computeMembershipProgress(
      membership.startAtIso,
      membership.expiresAtIso,
      serverOffsetMs,
    ),
  );

  useEffect(() => {
    const update = () => {
      setTick(computeCalendarCountdown(membership.expiresAtIso, serverOffsetMs));
      setProgress(
        computeMembershipProgress(
          membership.startAtIso,
          membership.expiresAtIso,
          serverOffsetMs,
        ),
      );
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [membership.expiresAtIso, membership.startAtIso, serverOffsetMs]);

  const badge = getStatusBadge(membership.computedStatus, tick.isExpired);

  const units = [
    { label: 'Months', value: tick.months },
    { label: 'Days', value: tick.days },
    { label: 'Hours', value: tick.hours },
    { label: 'Minutes', value: tick.minutes },
    { label: 'Seconds', value: tick.seconds },
  ];

  return (
    <div className="rounded-[22px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-[0_6px_22px_rgba(41,56,76,0.04)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E4EDFA] text-[#477BC4]">
            <Award className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[#29384C]">
                {membership.plan.name}
              </h2>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.classes}`}
              >
                {badge.label}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#64748B]">
              {membership.hall.name} • Cabin{' '}
              <strong className="text-[#477BC4]">
                {membership.seat.seatNumber}
              </strong>{' '}
              • {membership.timeSlot.name}
            </p>
          </div>
        </div>

        <Link
          to="/student/renew"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#477BC4] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#3A68A9]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Renew Membership
        </Link>
      </div>

      {/* Live 5-Unit IST Countdown */}
      <div className="mt-5 grid grid-cols-5 gap-2 sm:gap-3">
        {units.map((u) => (
          <div
            key={u.label}
            className="flex flex-col items-center justify-center rounded-2xl border border-[#E3EAF2] bg-[#F4F8FF]/70 px-1.5 py-3 text-center"
          >
            <span className="tabular-nums-jakarta text-xl font-bold text-[#29384C] transition-opacity duration-150 sm:text-2xl">
              {String(u.value).padStart(2, '0')}
            </span>
            <span className="mt-1 text-[10px] font-semibold tracking-wide text-[#64748B] sm:text-[11px]">
              {u.label}
            </span>
          </div>
        ))}
      </div>

      {/* Dynamic Progress Bar */}
      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#64748B]">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-[#477BC4]" />
            Membership Elapsed: {progress}%
          </span>
          <span>Expires: {formatIstDateTime(membership.expiresAtIso)} IST</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              tick.isExpired
                ? 'bg-[#DC2626]'
                : progress >= 85
                  ? 'bg-[#D97706]'
                  : 'bg-[#477BC4]'
            }`}
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {tick.isExpired ? (
        <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-[#FECACA] bg-[#FFF1F2] px-4 py-3 text-xs font-semibold text-[#9F1239]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Your membership has expired. Renew your membership to continue using
            Sankalp Library.
          </span>
        </div>
      ) : null}

      {!compact ? (
        <dl className="mt-4 grid gap-3 border-t border-[#E3EAF2] pt-4 text-xs sm:grid-cols-3">
          <div>
            <dt className="text-[#64748B]">Start Date &amp; Time</dt>
            <dd className="mt-0.5 font-semibold text-[#29384C]">
              {formatIstDateTime(membership.startAtIso)} IST
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Total Duration</dt>
            <dd className="mt-0.5 font-semibold text-[#29384C]">
              {membership.plan.durationValue}{' '}
              {membership.plan.durationUnit.toLowerCase()}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Refundable Deposit</dt>
            <dd className="mt-0.5 font-semibold text-[#29384C]">
              ₹{(membership.depositPaise / 100).toLocaleString('en-IN')}
            </dd>
          </div>
        </dl>
      ) : null}
    </div>
  );
}
