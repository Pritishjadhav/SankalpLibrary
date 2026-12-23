export interface CountdownParts {
  months: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  remainingMs: number;
  isExpired: boolean;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Computes exact remaining calendar Months | Days | Hours | Minutes | Seconds
 * in Asia/Kolkata timezone using server-synchronized time, never returning negative values.
 */
export function computeCalendarCountdown(
  expiresAtIso: string,
  serverOffsetMs = 0,
): CountdownParts {
  const nowMs = Date.now() + serverOffsetMs;
  const targetMs = new Date(expiresAtIso).getTime();

  if (!Number.isFinite(targetMs) || nowMs >= targetMs) {
    return {
      months: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      remainingMs: 0,
      isExpired: true,
    };
  }

  // Shift both timestamps into IST wall-clock UTC representation for calendar-month arithmetic
  const nowIst = new Date(nowMs + IST_OFFSET_MS);
  const endIst = new Date(targetMs + IST_OFFSET_MS);

  let months =
    (endIst.getUTCFullYear() - nowIst.getUTCFullYear()) * 12 +
    (endIst.getUTCMonth() - nowIst.getUTCMonth());

  const testAnchor = new Date(nowIst.getTime());
  testAnchor.setUTCMonth(testAnchor.getUTCMonth() + months);

  if (testAnchor.getTime() > endIst.getTime()) {
    months = Math.max(0, months - 1);
  }

  const afterMonths = new Date(nowIst.getTime());
  afterMonths.setUTCMonth(afterMonths.getUTCMonth() + months);

  let diffMs = Math.max(0, endIst.getTime() - afterMonths.getTime());

  const days = Math.floor(diffMs / (24 * 60 * 60 * 1000));
  diffMs -= days * 24 * 60 * 60 * 1000;

  const hours = Math.floor(diffMs / (60 * 60 * 1000));
  diffMs -= hours * 60 * 60 * 1000;

  const minutes = Math.floor(diffMs / (60 * 1000));
  diffMs -= minutes * 60 * 1000;

  const seconds = Math.floor(diffMs / 1000);

  return {
    months,
    days,
    hours,
    minutes,
    seconds,
    remainingMs: targetMs - nowMs,
    isExpired: false,
  };
}

export function computeMembershipProgress(
  startAtIso: string,
  expiresAtIso: string,
  serverOffsetMs = 0,
): number {
  const startMs = new Date(startAtIso).getTime();
  const endMs = new Date(expiresAtIso).getTime();
  const nowMs = Date.now() + serverOffsetMs;
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return 100;
  }
  const pct = ((nowMs - startMs) / (endMs - startMs)) * 100;
  return Math.min(100, Math.max(0, Math.round(pct)));
}

export function formatIstDateTime(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(iso));
}
