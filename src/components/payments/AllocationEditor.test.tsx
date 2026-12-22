import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { AllocationEditor } from './AllocationEditor';
import { dueKey, dueName, siteName, splitTotal } from './allocationLabels';
import { renderWithProviders } from '../../test/render';
import type { OpenDue } from '../../types';

const dues: OpenDue[] = [
  {
    kind: 'opening',
    openingSite: 'A',
    siteCode: 'A',
    dueDate: '2025-04-01',
    amount: 300,
    left: 300,
  },
  {
    kind: 'opening',
    openingSite: null,
    siteCode: null,
    dueDate: '2025-04-01',
    amount: 100,
    left: 0,
  },
  {
    kind: 'bill',
    billId: 'b1',
    billNumber: 'B-001',
    siteCode: 'A',
    dueDate: '2026-10-01',
    amount: 900,
    left: 900,
  },
];

describe('split helpers', () => {
  it('adds typed amounts, ignoring blanks and junk', () => {
    expect(splitTotal({ a: '100.5', b: '', c: 'x', d: '-4', e: '20' })).toBe(120.5);
  });

  it('names dues the same way as the backend keys them', () => {
    expect(dueKey({ billId: 'b1' })).toBe('bill:b1');
    expect(dueKey({ openingSite: null })).toBe('opening:@default');
    expect(dueKey({ openingSite: 'A' })).toBe('opening:A');
    expect(dueName({ kind: 'opening', siteCode: 'A' })).toBe('Old balance, A');
    expect(dueName({ kind: 'bill', billNumber: 'B-9' })).toBe('B-9');
    expect(siteName('A')).toBe('A');
  });
});

describe('AllocationEditor', () => {
  it('shows a box per due and the running total', async () => {
    const onChange = vi.fn();
    const { user } = renderWithProviders(
      <AllocationEditor
        dues={dues}
        value={{ 'bill:b1': '200' }}
        onChange={onChange}
        amount={500}
        onAutomatic={vi.fn()}
      />
    );
    expect(screen.getByLabelText('Amount for Old balance, A')).toHaveValue(null);
    expect(screen.getByLabelText('Amount for B-001')).toHaveValue(200);
    expect(screen.getByText(/Assigned/)).toHaveTextContent('Assigned ₹200 of ₹500');
    await user.type(screen.getByLabelText('Amount for Old balance, A'), '5');
    expect(onChange).toHaveBeenLastCalledWith({ 'bill:b1': '200', 'opening:A': '5' });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('waits for the dues', () => {
    renderWithProviders(
      <AllocationEditor
        dues={undefined}
        value={{}}
        onChange={vi.fn()}
        amount={1}
        onAutomatic={vi.fn()}
      />
    );
    expect(screen.getByRole('status')).toBeInTheDocument();
  });
});
