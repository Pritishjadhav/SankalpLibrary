import { describe, expect, it } from 'vitest';
import {
  computeCalendarBilling,
  EXTRA_DAY_RATE_PAISE,
  formatCalendarDateIn,
  formatInr,
} from './membershipBilling';

describe('membershipBilling', () => {
  it('charges zero extra days when starting on the 1st of a month', () => {
    const res = computeCalendarBilling({
      startDateIso: '2027-01-01',
      durationValue: 1,
      durationUnit: 'MONTHS',
      baseFeePaise: 70000,
      depositPaise: 100000,
    });

    expect(res.extraDays).toBe(0);
    expect(res.extraChargesPaise).toBe(0);
    expect(res.planStartDate).toBe('2027-01-01');
    expect(res.endDate).toBe('2027-01-31');
    expect(res.totalPayablePaise).toBe(170000);
    expect(formatInr(res.totalPayablePaise)).toBe('₹1,700');
  });

  it('matches the exact 25 January 2027 mid-month 1 Month Plan example', () => {
    const res = computeCalendarBilling({
      startDateIso: '2027-01-25',
      durationValue: 1,
      durationUnit: 'MONTHS',
      baseFeePaise: 70000,
      depositPaise: 100000,
    });

    expect(res.extraDays).toBe(7);
    expect(res.extraDayRatePaise).toBe(EXTRA_DAY_RATE_PAISE);
    expect(res.extraChargesPaise).toBe(16331);
    expect(res.planStartDate).toBe('2027-02-01');
    expect(res.endDate).toBe('2027-02-28');
    expect(res.totalPayablePaise).toBe(186331);
    expect(formatInr(res.extraChargesPaise)).toBe('₹163.31');
    expect(formatInr(res.totalPayablePaise)).toBe('₹1,863.31');
    expect(formatCalendarDateIn(res.startDate)).toBe('25 January 2027');
    expect(formatCalendarDateIn(res.endDate)).toBe('28 February 2027');
  });

  it('handles leap-year February (2028 has 29 days)', () => {
    const res = computeCalendarBilling({
      startDateIso: '2028-02-15',
      durationValue: 1,
      durationUnit: 'MONTHS',
      baseFeePaise: 70000,
    });

    // Feb 15..29 inclusive = 15 days
    expect(res.extraDays).toBe(15);
    expect(res.extraChargesPaise).toBe(15 * 2333);
    expect(res.planStartDate).toBe('2028-03-01');
    expect(res.endDate).toBe('2028-03-31');

    const feb1 = computeCalendarBilling({
      startDateIso: '2028-02-01',
      durationValue: 1,
      durationUnit: 'MONTHS',
      baseFeePaise: 70000,
    });
    expect(feb1.extraDays).toBe(0);
    expect(feb1.endDate).toBe('2028-02-29');
  });

  it('handles 30-day months and year transitions correctly', () => {
    const april = computeCalendarBilling({
      startDateIso: '2027-04-20',
      durationValue: 1,
      durationUnit: 'MONTHS',
      baseFeePaise: 70000,
    });
    expect(april.extraDays).toBe(11);
    expect(april.planStartDate).toBe('2027-05-01');
    expect(april.endDate).toBe('2027-05-31');

    const decYearTransition = computeCalendarBilling({
      startDateIso: '2027-12-20',
      durationValue: 3,
      durationUnit: 'MONTHS',
      baseFeePaise: 200000,
    });
    expect(decYearTransition.extraDays).toBe(12);
    expect(decYearTransition.planStartDate).toBe('2028-01-01');
    expect(decYearTransition.endDate).toBe('2028-03-31');
  });

  it('handles 12-month annual plans starting mid-month', () => {
    const annual = computeCalendarBilling({
      startDateIso: '2027-03-10',
      durationValue: 12,
      durationUnit: 'MONTHS',
      baseFeePaise: 720000,
    });
    expect(annual.extraDays).toBe(22);
    expect(annual.planStartDate).toBe('2027-04-01');
    expect(annual.endDate).toBe('2028-03-31');
  });
});
