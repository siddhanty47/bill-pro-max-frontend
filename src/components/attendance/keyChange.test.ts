import { describe, expect, it } from 'vitest';
import type { TeamDayRow } from '../../types';
import { keyChange } from './keyChange';

const row = (over: Partial<TeamDayRow> = {}): TeamDayRow => ({
  employeeId: 'e1',
  name: 'Ravi',
  policyName: 'Crew',
  shiftHours: 9,
  isOffDay: false,
  status: null,
  overtimeHours: 0,
  notes: '',
  ...over,
});

describe('keyChange', () => {
  it('a digit on a present or unmarked row sets overtime on a present day', () => {
    expect(keyChange(row({ status: 'present' }), '2')).toEqual({
      status: 'present',
      overtimeHours: 2,
    });
    expect(keyChange(row(), '3')).toEqual({ status: 'present', overtimeHours: 3 });
  });

  it('a digit on an absent, half-day or leave row marks it present with the hours', () => {
    for (const status of ['absent', 'half-day', 'leave'] as const) {
      expect(keyChange(row({ status }), '2')).toEqual({ status: 'present', overtimeHours: 2 });
    }
  });

  it('the same hours again does nothing', () => {
    expect(keyChange(row({ status: 'present', overtimeHours: 2 }), '2')).toBeNull();
  });
});
