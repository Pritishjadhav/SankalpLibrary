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

export function getKolkataDayBounds(isoDate: string): {
  dayDate: Date;
  weekAhead: Date;
} {
  const dayDate = parseCalendarDate(isoDate);
  const weekAhead = new Date(dayDate.getTime() + 7 * 24 * 60 * 60 * 1000);
  return { dayDate, weekAhead };
}

export function resolveKolkataDateRange(
  preset: string,
  todayIso: string,
  customFrom?: string,
  customTo?: string,
): { startUtc: Date; endUtc: Date; fromIso: string; toIso: string } {
  const [y, m, d] = todayIso.split('-').map(Number);
  const todayMidnight = new Date(Date.UTC(y, m - 1, d));

  const formatIso = (dt: Date) => dt.toISOString().slice(0, 10);
  const toIstStart = (iso: string) => new Date(`${iso}T00:00:00+05:30`);
  const toIstEnd = (iso: string) => new Date(`${iso}T23:59:59.999+05:30`);

  let fromIso = `${todayIso.slice(0, 7)}-01`;
  let toIso = todayIso;

  if (preset === 'today') {
    fromIso = todayIso;
    toIso = todayIso;
  } else if (preset === 'yesterday') {
    const yest = new Date(todayMidnight.getTime() - 24 * 60 * 60 * 1000);
    fromIso = formatIso(yest);
    toIso = fromIso;
  } else if (preset === 'this_week') {
    const dayOfWeek = todayMidnight.getUTCDay();
    const diffToMon = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const mon = new Date(
      todayMidnight.getTime() - diffToMon * 24 * 60 * 60 * 1000,
    );
    fromIso = formatIso(mon);
    toIso = todayIso;
  } else if (preset === 'last_month') {
    const firstPrev = new Date(Date.UTC(y, m - 2, 1));
    const lastPrev = new Date(Date.UTC(y, m - 1, 0));
    fromIso = formatIso(firstPrev);
    toIso = formatIso(lastPrev);
  } else if (preset === 'this_year') {
    fromIso = `${y}-01-01`;
    toIso = todayIso;
  } else if (
    preset === 'custom' &&
    customFrom &&
    customTo &&
    /^\d{4}-\d{2}-\d{2}$/.test(customFrom) &&
    /^\d{4}-\d{2}-\d{2}$/.test(customTo)
  ) {
    fromIso = customFrom <= customTo ? customFrom : customTo;
    toIso = customFrom <= customTo ? customTo : customFrom;
  }

  return {
    startUtc: toIstStart(fromIso),
    endUtc: toIstEnd(toIso),
    fromIso,
    toIso,
  };
}
