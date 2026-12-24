import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../test/render';
import { ClosureSummary } from './ClosureSummary';
import type { SiteClosure } from '../../types';

const closure = (over: Partial<SiteClosure> = {}): SiteClosure => ({
  _id: 'sc1',
  businessId: 'biz-1',
  partyId: 'p1',
  agreementId: 'AG-001',
  agreementIds: ['AG-001'],
  siteCode: 'X',
  windowFrom: '2026-11-01T00:00:00.000Z',
  closeDate: '2026-12-10T00:00:00.000Z',
  lostRent: [],
  lostRentTotal: 800,
  items: [
    {
      itemId: 'i1',
      itemName: 'Plate',
      atSite: 10,
      returned: 6,
      lost: 4,
      owned: 100,
      lostValue: 2800,
      noCost: false,
    },
  ],
  returnChallanId: 'c9',
  money: [
    {
      purpose: 'security',
      held: 5000,
      action: 'adjust',
      amount: 1000,
      depositEntryIds: ['d1'],
      status: 'done',
    },
    {
      purpose: 'security',
      held: 5000,
      action: 'refund',
      amount: 4000,
      depositEntryIds: [],
      status: 'failed',
      error: 'account closed',
    },
  ],
  previousStatus: 'active',
  reason: 'Client stopped paying',
  closedBy: { userId: 'u1', name: 'Owner' },
  createdAt: '2026-12-10T10:00:00.000Z',
  updatedAt: '2026-12-10T10:00:00.000Z',
  ...over,
});

describe('ClosureSummary', () => {
  it('shows the loss, pieces and each money row', () => {
    renderWithProviders(<ClosureSummary closure={closure()} challanNumber="R-0009" />);
    expect(screen.getByText('10 Dec 2026')).toBeInTheDocument();
    expect(screen.getByText('₹800')).toBeInTheDocument();
    expect(screen.getByText('Not billed, not counted in profit')).toBeInTheDocument();
    expect(screen.getByText('4 · ₹2,800')).toBeInTheDocument();
    expect(screen.getByText('Set against bills ₹1,000')).toBeInTheDocument();
    expect(screen.getByText('Refund of ₹4,000 failed')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /R-0009/ })).toHaveAttribute('href', '/challans/c9');
  });
});
