import { describe, expect, it } from 'vitest';
import {
  computeCalendarBilling,
  computeCalendarMonthRangeBilling,
  EXTRA_DAY_RATE_PAISE,
  formatCalendarDateIn,
  formatInr,
  getLastDayOfMonthIso,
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

  it('computes last day of month accurately across 28/29/30/31-day months', () => {
    expect(getLastDayOfMonthIso('2027-01')).toBe('2027-01-31');
    expect(getLastDayOfMonthIso('2027-02')).toBe('2027-02-28');
    expect(getLastDayOfMonthIso('2028-02')).toBe('2028-02-29'); // leap year
    expect(getLastDayOfMonthIso('2027-04')).toBe('2027-04-30');
    expect(getLastDayOfMonthIso('2027-12')).toBe('2027-12-31');
  });

  it('charges full monthly fee when starting on the 1st of a month across 1, 2, or 3 months', () => {
    const oneMonth = computeCalendarMonthRangeBilling({
      startDateIso: '2027-01-01',
      endMonth: '2027-01',
      monthlyFeePaise: 70000,
    });
    expect(oneMonth.extraDays).toBe(0);
    expect(oneMonth.fullMonths).toBe(1);
    expect(oneMonth.totalMembershipFeePaise).toBe(70000);
    expect(oneMonth.endDate).toBe('2027-01-31');

    const twoMonths = computeCalendarMonthRangeBilling({
      startDateIso: '2027-01-01',
      endMonth: '2027-02',
      monthlyFeePaise: 70000,
    });
    expect(twoMonths.extraDays).toBe(0);
    expect(twoMonths.fullMonths).toBe(2);
    expect(twoMonths.totalMembershipFeePaise).toBe(140000);
    expect(twoMonths.endDate).toBe('2027-02-28');

    const threeMonths = computeCalendarMonthRangeBilling({
      startDateIso: '2027-01-01',
      endMonth: '2027-03',
      monthlyFeePaise: 70000,
    });
    expect(threeMonths.extraDays).toBe(0);
    expect(threeMonths.fullMonths).toBe(3);
    expect(threeMonths.totalMembershipFeePaise).toBe(210000);
    expect(threeMonths.endDate).toBe('2027-03-31');
  });

  it('charges 30 days at ₹23.33 when starting on 2nd January through January', () => {
    const res = computeCalendarMonthRangeBilling({
      startDateIso: '2027-01-02',
      endMonth: '2027-01',
      monthlyFeePaise: 70000,
    });
    expect(res.extraDays).toBe(30);
    expect(res.fullMonths).toBe(0);
    expect(res.extraChargesPaise).toBe(69990);
    expect(res.totalMembershipFeePaise).toBe(69990);
    expect(formatInr(res.totalMembershipFeePaise)).toBe('₹699.90');
    expect(res.endDate).toBe('2027-01-31');
  });

  it('computes 15th Jan to March 2027 as 17 partial days + 2 full months (₹1,796.61)', () => {
    const res = computeCalendarMonthRangeBilling({
      startDateIso: '2027-01-15',
      endMonth: '2027-03',
      monthlyFeePaise: 70000,
      depositPaise: 100000,
    });
    expect(res.extraDays).toBe(17);
    expect(res.extraChargesPaise).toBe(39661);
    expect(res.fullMonths).toBe(2);
    expect(res.baseFeePaise).toBe(140000);
    expect(res.totalMembershipFeePaise).toBe(179661);
    expect(res.totalPayablePaise).toBe(279661);
    expect(res.endDate).toBe('2027-03-31');
    expect(res.monthBreakdown).toHaveLength(3);
    expect(res.monthBreakdown[0].type).toBe('PARTIAL');
    expect(res.monthBreakdown[1].type).toBe('FULL');
    expect(res.monthBreakdown[2].type).toBe('FULL');
  });

  it('handles last day of month, leap-year Feb, Dec->Jan transition, and Old vs New Admission deposit', () => {
    const lastDay = computeCalendarMonthRangeBilling({
      startDateIso: '2027-01-31',
      endMonth: '2027-02',
      monthlyFeePaise: 70000,
    });
    expect(lastDay.extraDays).toBe(1);
    expect(lastDay.extraChargesPaise).toBe(2333);
    expect(lastDay.fullMonths).toBe(1);
    expect(lastDay.totalMembershipFeePaise).toBe(72333);
    expect(lastDay.endDate).toBe('2027-02-28');

    const leapFeb = computeCalendarMonthRangeBilling({
      startDateIso: '2028-02-15',
      endMonth: '2028-02',
      monthlyFeePaise: 70000,
    });
    expect(leapFeb.extraDays).toBe(15);
    expect(leapFeb.endDate).toBe('2028-02-29');

    const decToFeb = computeCalendarMonthRangeBilling({
      startDateIso: '2027-12-20',
      endMonth: '2028-02',
      monthlyFeePaise: 70000,
      depositPaise: 0, // Old Admission
    });
    expect(decToFeb.extraDays).toBe(12);
    expect(decToFeb.fullMonths).toBe(2);
    expect(decToFeb.depositPaise).toBe(0);
    expect(decToFeb.endDate).toBe('2028-02-29');
    expect(decToFeb.totalPayablePaise).toBe(decToFeb.totalMembershipFeePaise);
  });

  it('rejects endMonth earlier than startDate month', () => {
    expect(() =>
      computeCalendarMonthRangeBilling({
        startDateIso: '2027-03-01',
        endMonth: '2027-02',
        monthlyFeePaise: 70000,
      }),
    ).toThrow(/earlier/i);
  });
});
