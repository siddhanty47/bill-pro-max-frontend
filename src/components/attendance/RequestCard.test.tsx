import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AttendanceRequestView } from '../../types';
import { RequestCard } from './RequestCard';

const request = (over: Partial<AttendanceRequestView> = {}): AttendanceRequestView => ({
  _id: 'r1',
  businessId: 'biz-1',
  employeeId: 'e1',
  employeeName: 'Ravi',
  requestedBy: 'u2',
  requesterName: 'Ravi K',
  requesterRole: 'staff',
  from: '2026-12-20',
  to: '2026-12-20',
  status: 'present',
  reason: 'Worked late',
  state: 'pending',
  createdAt: '2026-12-24T05:00:00.000Z',
  updatedAt: '2026-12-24T05:00:00.000Z',
  canDecide: false,
  canCancel: false,
  ...over,
});

describe('RequestCard', () => {
  it('shows overtime on a present request', () => {
    render(<RequestCard request={request({ overtimeHours: 2 })} />);
    expect(screen.getByText('+2h overtime')).toBeInTheDocument();
  });

  it('shows no overtime on a non-present request (it is never paid)', () => {
    render(<RequestCard request={request({ status: 'absent', overtimeHours: 2 })} />);
    expect(screen.queryByText(/overtime/)).toBeNull();
  });
});
