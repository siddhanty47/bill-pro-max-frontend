import { describe, expect, it } from 'vitest';
import { policySummary } from './policySummary';
import type { PolicyRules } from '../../types';

const base: PolicyRules = {
  payType: 'daily',
  shiftHours: 9,
  weeklyOffs: [0],
  overtime: { kind: 'none', value: 0 },
  offDayWork: { kind: 'day_multiplier', value: 2 },
  paidLeave: { per: 'year', days: 0, carryForward: false, carryCap: 0 },
};

describe('policySummary', () => {
  it('names the weekly offs', () => {
    expect(policySummary(base).offs).toBe('Sun off');
    expect(policySummary({ ...base, weeklyOffs: [6, 5] }).offs).toBe('Fri, Sat off');
    expect(policySummary({ ...base, weeklyOffs: [] }).offs).toBe('No weekly off');
  });

  it.each([
    [{ kind: 'none', value: 0 }, 'No overtime pay'],
    [{ kind: 'hour_amount', value: 50 }, '₹50 / hour'],
    [{ kind: 'hour_multiplier', value: 1.5 }, '1.5 × hourly wage'],
    [{ kind: 'shift_amount', value: 400 }, '₹400 per extra shift'],
    [{ kind: 'shift_multiplier', value: 1 }, '1 × day wage per extra shift'],
  ] as const)('describes overtime %o', (overtime, text) => {
    expect(policySummary({ ...base, overtime }).overtime).toBe(text);
  });

  it('works an example rate out for multiplier kinds', () => {
    const sample = { dayWage: 600 };
    expect(
      policySummary({ ...base, overtime: { kind: 'hour_multiplier', value: 1.5 } }, sample).overtime
    ).toBe('1.5 × hourly wage (₹100/h)');
    expect(
      policySummary({ ...base, overtime: { kind: 'shift_multiplier', value: 1 } }, sample).overtime
    ).toBe('1 × day wage per extra shift (₹600/shift)');
    expect(
      policySummary({ ...base, overtime: { kind: 'hour_amount', value: 50 } }, sample).overtime
    ).toBe('₹50 / hour');
  });

  it('describes the off-day rule', () => {
    expect(policySummary(base).offDay).toBe('Off day worked: 2 × day wage');
    expect(policySummary({ ...base, offDayWork: { kind: 'day_amount', value: 500 } }).offDay).toBe(
      'Off day worked: ₹500 / day'
    );
  });

  it('describes paid leave', () => {
    expect(policySummary(base).leave).toBe('No paid leave');
    expect(
      policySummary({
        ...base,
        paidLeave: { per: 'year', days: 12, carryForward: false, carryCap: 0 },
      }).leave
    ).toBe('12 paid leave / year');
    expect(
      policySummary({
        ...base,
        paidLeave: { per: 'month', days: 1, carryForward: true, carryCap: 6 },
      }).leave
    ).toBe('1 paid leave / month, carry up to 6');
  });
});
