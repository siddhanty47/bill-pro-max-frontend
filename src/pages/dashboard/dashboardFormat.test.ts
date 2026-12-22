import { describe, expect, it } from 'vitest';
import { dayRange, istMonthLabel, monthChange, stockReturnText } from './dashboardFormat';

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
