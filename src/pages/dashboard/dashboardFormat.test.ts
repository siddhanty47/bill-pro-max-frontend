import { describe, expect, it } from 'vitest';
import {
  firstMonthNote,
  byFinancialYear,
  dayRange,
  fyLabel,
  istMonthLabel,
  marginPct,
  monthChange,
  stockReturnText,
} from './dashboardFormat';

describe('istMonthLabel', () => {
  it('names a month counted back from today in India', () => {
    const dec21 = new Date('2026-12-21T06:30:00Z');
    expect(istMonthLabel(-1, dec21)).toBe('Nov');
    expect(istMonthLabel(-2, dec21)).toBe('Oct');
  });

  it('wraps the year and never skips a month on the 31st', () => {
    const jan31 = new Date('2027-01-31T06:30:00Z');
    expect(istMonthLabel(-1, jan31)).toBe('Dec');
    expect(istMonthLabel(-2, jan31)).toBe('Nov');
  });

  it('uses the Indian day: 00:10 IST on 1 January is already January', () => {
    expect(istMonthLabel(-2, new Date('2026-12-31T18:40:00Z'))).toBe('Nov');
  });
});

describe('monthChange', () => {
  it('compares against a named month', () => {
    expect(monthChange({ value: 450000, previous: 400000 }, 'Oct')).toEqual({
      change: { direction: 'up', text: '13% vs Oct' },
      tone: 'positive',
    });
  });

  it('says last month by default', () => {
    expect(monthChange({ value: 50, previous: 100 }).change?.text).toBe('50% vs last month');
  });
});

describe('dayRange', () => {
  it('reads "1–21 Dec" for a month so far, "1 Dec" on the 1st', () => {
    expect(dayRange('2026-12-01', '2026-12-21')).toBe('1–21 Dec');
    expect(dayRange('2026-12-01', '2026-12-01')).toBe('1 Dec');
  });
});

describe('monthChange from a loss', () => {
  it('reads a smaller loss as an improvement', () => {
    expect(monthChange({ value: -10000, previous: -20000 }, 'Oct')).toEqual({
      change: { direction: 'up', text: '50% vs Oct' },
      tone: 'positive',
    });
  });
});

describe('stockReturnText', () => {
  it('gives the yearly return on cost and the time stock takes to pay for itself', () => {
    expect(stockReturnText({ rent12m: 38000, stockValue: 100000 })).toEqual({
      pct: 38,
      payback: 'pays for itself in about 2 yr 8 mo',
    });
  });

  it('reads whole years and months alone', () => {
    expect(stockReturnText({ rent12m: 25000, stockValue: 100000 }).payback).toBe(
      'pays for itself in about 4 yr'
    );
    expect(stockReturnText({ rent12m: 150000, stockValue: 100000 }).payback).toBe(
      'pays for itself in about 8 mo'
    );
  });

  it('has no payback when nothing was earned', () => {
    expect(stockReturnText({ rent12m: 0, stockValue: 100000 })).toEqual({ pct: 0 });
  });
});

describe('fyLabel', () => {
  it('names a financial year from its 1 April', () => {
    expect(fyLabel('2026-04-01')).toBe('FY 26-27');
    expect(fyLabel('1999-04-01')).toBe('FY 99-00');
  });
});

describe('marginPct', () => {
  it('is profit as a whole % of billed, null with nothing billed', () => {
    expect(marginPct(46000, 100000)).toBe(46);
    expect(marginPct(-5000, 20000)).toBe(-25);
    expect(marginPct(-5000, 0)).toBeNull();
  });
});

describe('byFinancialYear', () => {
  const m = (t: string, billed: number, costs: number) => ({
    t,
    billed,
    costs,
    profit: billed - costs,
  });

  it('adds months up per financial year (April to March), leaving out years with no billing', () => {
    const years = byFinancialYear([
      m('2025-02-01', 0, 400), // FY 24-25: wear only
      m('2025-04-01', 0, 400), // FY 25-26: wear only
      m('2026-03-01', 0, 400),
      m('2026-04-01', 1000, 400), // FY 26-27
      m('2026-11-01', 2000, 500),
    ]);
    expect(years).toEqual([
      { t: '2026-04-01', billed: 3000, costs: 900, profit: 2100, soFar: true },
    ]);
  });

  it('marks a year complete once it reaches March', () => {
    const years = byFinancialYear([m('2025-04-01', 100, 50), m('2026-03-01', 100, 50)]);
    expect(years).toEqual([
      { t: '2025-04-01', billed: 200, costs: 100, profit: 100, soFar: false },
    ]);
  });
});

describe('firstMonthNote', () => {
  const zero = { value: 0, previous: 0 };
  const none = { billed: zero, collected: zero, profit: zero, cashKept: zero, stockBought: 0 };

  it('explains four zeros, and is gone with the first figure', () => {
    expect(firstMonthNote(none)).toMatch(/^These are for full months\. \w+ shows here in \w+\.$/);
    expect(firstMonthNote({ ...none, collected: { value: 5, previous: 0 } })).toBeNull();
    expect(firstMonthNote({ ...none, profit: { value: -5, previous: 0 } })).toBeNull();
  });
});
