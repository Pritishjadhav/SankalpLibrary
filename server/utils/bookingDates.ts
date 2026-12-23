import type { DurationUnit } from '@prisma/client';

/**
 * Returns today's date (YYYY-MM-DD) in Asia/Kolkata timezone.
 */
export function getKolkataTodayIso(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date());
}

/**
 * Parses a YYYY-MM-DD string into a UTC midnight Date representing that calendar day.
 */
export function parseCalendarDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) {
    throw new Error('Invalid date format. Expected YYYY-MM-DD.');
  }
  const dt = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
  if (Number.isNaN(dt.getTime())) {
    throw new Error('Invalid calendar date.');
  }
  return dt;
}

/**
 * Calculates inclusive membership end date using proper calendar-month/year
 * arithmetic (subtracting 1 day so e.g. Jan 1 + 1 Month = Jan 31).
 */
export function calculateMembershipEndDate(
  startDate: Date,
  durationValue: number,
  durationUnit: DurationUnit,
): Date {
  const year = startDate.getUTCFullYear();
  const month = startDate.getUTCMonth();
  const day = startDate.getUTCDate();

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

  // Inclusive end date is 1 day before endExclusive (min = startDate)
  const inclusiveEnd = new Date(endExclusive.getTime() - 24 * 60 * 60 * 1000);
  return inclusiveEnd < startDate ? startDate : inclusiveEnd;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function doTimeSlotsOverlap(
  slotA: { isFullDay: boolean; startTime: string; endTime: string },
  slotB: { isFullDay: boolean; startTime: string; endTime: string },
): boolean {
  if (slotA.isFullDay || slotB.isFullDay) return true;
  const aStart = toMinutes(slotA.startTime);
  const aEnd = toMinutes(slotA.endTime);
  const bStart = toMinutes(slotB.startTime);
  const bEnd = toMinutes(slotB.endTime);
  return aStart < bEnd && bStart < aEnd;
}
