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
