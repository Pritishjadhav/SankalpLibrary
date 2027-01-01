export const EXTRA_DAY_RATE_PAISE = 2333; // ₹23.33 per extra calendar day

export type BillingDurationUnit = 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS';

export interface CalendarBillingInput {
  startDateIso: string; // YYYY-MM-DD
  durationValue: number;
  durationUnit: BillingDurationUnit;
  baseFeePaise: number;
  depositPaise?: number;
  discountPaise?: number;
}

export interface CalendarBillingResult {
  startDate: string; // YYYY-MM-DD
  planStartDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  extraDays: number;
  extraDayRatePaise: number;
  extraChargesPaise: number;
  baseFeePaise: number;
  depositPaise: number;
  discountPaise: number;
  totalPayablePaise: number;
}

function parseIsoUtc(isoDate: string): Date {
  const parts = isoDate.split('-').map(Number);
  const [y, m, d] = parts;
  if (parts.length !== 3 || !y || !m || !d) {
    throw new Error('Invalid date format. Expected YYYY-MM-DD.');
  }
  const dt = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    throw new Error('Invalid calendar date.');
  }
  return dt;
}

function toIsoDate(dt: Date): string {
  return dt.toISOString().slice(0, 10);
}

/**
 * Calculates inclusive membership end date from `planStartDate` using
 * calendar-month/year arithmetic (e.g., Feb 1 + 1 Month = Feb 28/29).
 */
export function computeMembershipEndDateUtc(
  planStartDate: Date,
  durationValue: number,
  durationUnit: BillingDurationUnit,
): Date {
  const year = planStartDate.getUTCFullYear();
  const month = planStartDate.getUTCMonth();
  const day = planStartDate.getUTCDate();

  let endExclusive: Date;

  switch (durationUnit) {
    case 'DAYS':
      endExclusive = new Date(
        Date.UTC(year, month, day + durationValue, 0, 0, 0, 0),
      );
      break;
    case 'WEEKS':
      endExclusive = new Date(
        Date.UTC(year, month, day + durationValue * 7, 0, 0, 0, 0),
      );
      break;
    case 'MONTHS': {
      const targetMonth = month + durationValue;
      const lastDayOfTargetMonth = new Date(
        Date.UTC(year, targetMonth + 1, 0),
      ).getUTCDate();
      const clampedDay = Math.min(day, lastDayOfTargetMonth);
      endExclusive = new Date(
        Date.UTC(year, targetMonth, clampedDay, 0, 0, 0, 0),
      );
      break;
    }
    case 'YEARS': {
      const targetYear = year + durationValue;
      const lastDayOfTargetMonth = new Date(
        Date.UTC(targetYear, month + 1, 0),
      ).getUTCDate();
      const clampedDay = Math.min(day, lastDayOfTargetMonth);
      endExclusive = new Date(
        Date.UTC(targetYear, month, clampedDay, 0, 0, 0, 0),
      );
      break;
    }
  }

  const inclusiveEnd = new Date(endExclusive.getTime() - 24 * 60 * 60 * 1000);
  return inclusiveEnd < planStartDate ? planStartDate : inclusiveEnd;
}

/**
 * Authoritative calendar-based membership billing in integer paise:
 * - If startDate is the 1st of the month: 0 extra days, plan starts on startDate.
 * - Otherwise: charges ₹23.33 (2333 paise) per remaining calendar day in that
 *   month (inclusive of startDate), and starts the full plan on the 1st of
 *   the following month.
 */
export function computeCalendarBilling(
  input: CalendarBillingInput,
): CalendarBillingResult {
  const startDt = parseIsoUtc(input.startDateIso);
  const year = startDt.getUTCFullYear();
  const month = startDt.getUTCMonth();
  const day = startDt.getUTCDate();

  let extraDays = 0;
  let planStartDt = startDt;

  if (day > 1) {
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    extraDays = daysInMonth - day + 1;
    planStartDt = new Date(Date.UTC(year, month + 1, 1, 0, 0, 0, 0));
  }

  const extraChargesPaise = extraDays * EXTRA_DAY_RATE_PAISE;
  const endDt = computeMembershipEndDateUtc(
    planStartDt,
    input.durationValue,
    input.durationUnit,
  );

  const baseFeePaise = Math.max(0, Math.round(input.baseFeePaise));
  const depositPaise = Math.max(0, Math.round(input.depositPaise ?? 0));
  const discountPaise = Math.max(0, Math.round(input.discountPaise ?? 0));
  const totalPayablePaise = Math.max(
    0,
    baseFeePaise + extraChargesPaise + depositPaise - discountPaise,
  );

  return {
    startDate: toIsoDate(startDt),
    planStartDate: toIsoDate(planStartDt),
    endDate: toIsoDate(endDt),
    extraDays,
    extraDayRatePaise: EXTRA_DAY_RATE_PAISE,
    extraChargesPaise,
    baseFeePaise,
    depositPaise,
    discountPaise,
    totalPayablePaise,
  };
}

export interface MonthChargeLine {
  month: string; // YYYY-MM
  label: string; // e.g. January 2027
  type: 'PARTIAL' | 'FULL';
  days: number;
  amountPaise: number;
}

export interface CalendarMonthRangeInput {
  startDateIso: string; // YYYY-MM-DD
  endMonth: string; // YYYY-MM
  monthlyFeePaise: number;
  dailyRatePaise?: number;
  depositPaise?: number;
  discountPaise?: number;
}

export interface CalendarMonthRangeResult {
  startDate: string; // YYYY-MM-DD
  planStartDate: string; // YYYY-MM-DD
  endMonth: string; // YYYY-MM
  endDate: string; // YYYY-MM-DD (last day of endMonth)
  totalDays: number;
  extraDays: number; // partial month chargeable days
  extraDayRatePaise: number;
  extraChargesPaise: number; // partial month charges
  fullMonths: number;
  monthlyFeePaise: number;
  baseFeePaise: number; // fullMonths * monthlyFeePaise
  totalMembershipFeePaise: number; // extraChargesPaise + baseFeePaise
  depositPaise: number;
  discountPaise: number;
  totalPayablePaise: number;
  monthBreakdown: MonthChargeLine[];
}

export function getLastDayOfMonthIso(yearMonth: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(yearMonth);
  if (!m) {
    throw new Error('Invalid end month format. Expected YYYY-MM.');
  }
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) {
    throw new Error('Invalid month.');
  }
  const lastDt = new Date(Date.UTC(year, monthIdx + 1, 0, 0, 0, 0, 0));
  return toIsoDate(lastDt);
}

/**
 * Computes calendar-month membership billing from an exact `startDateIso` (YYYY-MM-DD)
 * through the last calendar day of `endMonth` (YYYY-MM):
 * - Starts on the 1st: every month from startMonth..endMonth is a full month at `monthlyFeePaise`.
 * - Starts after the 1st: remaining days in startMonth (inclusive) × `dailyRatePaise`,
 *   plus each subsequent complete month through endMonth at `monthlyFeePaise`.
 */
export function computeCalendarMonthRangeBilling(
  input: CalendarMonthRangeInput,
): CalendarMonthRangeResult {
  const startDt = parseIsoUtc(input.startDateIso);
  const startYear = startDt.getUTCFullYear();
  const startMonthIdx = startDt.getUTCMonth();
  const startDay = startDt.getUTCDate();
  const startYm = `${startYear}-${String(startMonthIdx + 1).padStart(2, '0')}`;

  const endMatch = /^(\d{4})-(\d{2})$/.exec(input.endMonth);
  if (!endMatch) {
    throw new Error('Invalid membership end month. Expected YYYY-MM.');
  }
  const endYear = Number(endMatch[1]);
  const endMonthIdx = Number(endMatch[2]) - 1;
  if (endMonthIdx < 0 || endMonthIdx > 11) {
    throw new Error('Invalid membership end month.');
  }

  const monthDiff = (endYear - startYear) * 12 + (endMonthIdx - startMonthIdx);
  if (monthDiff < 0) {
    throw new Error(
      'Membership End Month cannot be earlier than the Membership Start Date month.',
    );
  }

  const endDateIso = getLastDayOfMonthIso(input.endMonth);
  const endDt = parseIsoUtc(endDateIso);
  const totalDays =
    Math.round((endDt.getTime() - startDt.getTime()) / (24 * 60 * 60 * 1000)) +
    1;

  const monthlyFeePaise = Math.max(0, Math.round(input.monthlyFeePaise));
  const dailyRatePaise = Math.max(
    0,
    Math.round(input.dailyRatePaise ?? EXTRA_DAY_RATE_PAISE),
  );
  const depositPaise = Math.max(0, Math.round(input.depositPaise ?? 0));
  const discountPaise = Math.max(0, Math.round(input.discountPaise ?? 0));

  const monthBreakdown: MonthChargeLine[] = [];
  const fmtMonth = (y: number, mIdx: number) =>
    new Intl.DateTimeFormat('en-IN', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(y, mIdx, 1)));

  let extraDays = 0;
  let extraChargesPaise = 0;
  let fullMonths = 0;
  let planStartDt = startDt;

  if (startDay === 1) {
    fullMonths = monthDiff + 1;
    for (let i = 0; i < fullMonths; i += 1) {
      const dt = new Date(Date.UTC(startYear, startMonthIdx + i, 1));
      const y = dt.getUTCFullYear();
      const mIdx = dt.getUTCMonth();
      const daysInM = new Date(Date.UTC(y, mIdx + 1, 0)).getUTCDate();
      monthBreakdown.push({
        month: `${y}-${String(mIdx + 1).padStart(2, '0')}`,
        label: fmtMonth(y, mIdx),
        type: 'FULL',
        days: daysInM,
        amountPaise: monthlyFeePaise,
      });
    }
  } else {
    const daysInStartMonth = new Date(
      Date.UTC(startYear, startMonthIdx + 1, 0),
    ).getUTCDate();
    extraDays = daysInStartMonth - startDay + 1;
    extraChargesPaise = extraDays * dailyRatePaise;
    planStartDt = new Date(Date.UTC(startYear, startMonthIdx + 1, 1));

    monthBreakdown.push({
      month: startYm,
      label: fmtMonth(startYear, startMonthIdx),
      type: 'PARTIAL',
      days: extraDays,
      amountPaise: extraChargesPaise,
    });

    fullMonths = monthDiff;
    for (let i = 1; i <= fullMonths; i += 1) {
      const dt = new Date(Date.UTC(startYear, startMonthIdx + i, 1));
      const y = dt.getUTCFullYear();
      const mIdx = dt.getUTCMonth();
      const daysInM = new Date(Date.UTC(y, mIdx + 1, 0)).getUTCDate();
      monthBreakdown.push({
        month: `${y}-${String(mIdx + 1).padStart(2, '0')}`,
        label: fmtMonth(y, mIdx),
        type: 'FULL',
        days: daysInM,
        amountPaise: monthlyFeePaise,
      });
    }
  }

  const baseFeePaise = fullMonths * monthlyFeePaise;
  const totalMembershipFeePaise = extraChargesPaise + baseFeePaise;
  const totalPayablePaise = Math.max(
    0,
    totalMembershipFeePaise + depositPaise - discountPaise,
  );

  return {
    startDate: toIsoDate(startDt),
    planStartDate: toIsoDate(planStartDt),
    endMonth: input.endMonth,
    endDate: endDateIso,
    totalDays,
    extraDays,
    extraDayRatePaise: dailyRatePaise,
    extraChargesPaise,
    fullMonths,
    monthlyFeePaise,
    baseFeePaise,
    totalMembershipFeePaise,
    depositPaise,
    discountPaise,
    totalPayablePaise,
    monthBreakdown,
  };
}

/**
 * Formats integer paise in Indian currency (`₹1,863.31` or `₹700`).
 */
export function formatInr(paise: number): string {
  const hasSubUnit = Math.abs(paise) % 100 !== 0;
  return `₹${(paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: hasSubUnit ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Formats a YYYY-MM-DD calendar date or Date in Indian readable format (`25 January 2027`).
 */
export function formatCalendarDateIn(dateInput: string | Date): string {
  const dt =
    typeof dateInput === 'string'
      ? parseIsoUtc(dateInput.slice(0, 10))
      : dateInput;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dt);
}
