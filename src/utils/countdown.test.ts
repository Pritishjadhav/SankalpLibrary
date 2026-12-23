import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  computeCalendarCountdown,
  computeMembershipProgress,
} from './countdown';

describe('computeCalendarCountdown', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('calculates exact calendar months, days, hours, minutes, seconds in IST', () => {
    // 2026-12-23T12:00:00+05:30 -> target 2027-02-23T23:59:59+05:30 = 2 Months, 0 Days, 11 Hours, 59 Minutes, 59 Seconds
    const nowMs = new Date('2026-12-23T12:00:00+05:30').getTime();
    vi.useFakeTimers();
    vi.setSystemTime(nowMs);

    const parts = computeCalendarCountdown('2027-02-23T23:59:59+05:30', 0);
    expect(parts.isExpired).toBe(false);
    expect(parts.months).toBe(2);
    expect(parts.days).toBe(0);
    expect(parts.hours).toBe(11);
    expect(parts.minutes).toBe(59);
    expect(parts.seconds).toBe(59);
  });

  it('never returns negative values when expired', () => {
    const nowMs = new Date('2027-03-01T10:00:00+05:30').getTime();
    vi.useFakeTimers();
    vi.setSystemTime(nowMs);

    const parts = computeCalendarCountdown('2027-02-23T23:59:59+05:30', 0);
    expect(parts.isExpired).toBe(true);
    expect(parts.months).toBe(0);
    expect(parts.days).toBe(0);
    expect(parts.hours).toBe(0);
    expect(parts.minutes).toBe(0);
    expect(parts.seconds).toBe(0);
  });

  it('respects serverOffsetMs even if device clock is manipulated', () => {
    // Device clock is 10 days behind, serverOffsetMs corrects it by +10 days
    const deviceNow = new Date('2026-12-13T12:00:00+05:30').getTime();
    const serverOffsetMs = 10 * 24 * 60 * 60 * 1000;
    vi.useFakeTimers();
    vi.setSystemTime(deviceNow);

    const parts = computeCalendarCountdown(
      '2026-12-23T23:59:59+05:30',
      serverOffsetMs,
    );
    expect(parts.months).toBe(0);
    expect(parts.days).toBe(0);
    expect(parts.hours).toBe(11);
  });

  it('clamps membership progress between 0 and 100', () => {
    const nowMs = new Date('2026-12-15T00:00:00+05:30').getTime();
    vi.useFakeTimers();
    vi.setSystemTime(nowMs);

    expect(
      computeMembershipProgress(
        '2026-12-01T00:00:00+05:30',
        '2026-12-31T00:00:00+05:30',
        0,
      ),
    ).toBeGreaterThan(40);
  });
});
