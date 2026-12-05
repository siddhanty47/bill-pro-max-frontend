import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderWithProviders } from '../../../test/render';
import { SalesRegisterPreview } from './SalesRegisterPreview';
import { RevenueBreakdownPreview } from './RevenueBreakdownPreview';
import { CollectionsPreview } from './CollectionsPreview';
import { ChallanRegisterPreview } from './ChallanRegisterPreview';
import { CartageSummaryPreview } from './CartageSummaryPreview';

const base = {
  business: { name: 'Patel Scaffold' },
  period: { from: '2026-10-01', to: '2026-10-31' },
  filters: '',
};
const zero = { rent: 0, damage: 0, cartage: 0, discount: 0, notes: 0, net: 0 };

describe('register previews', () => {
  it('sales register: invoices and notes, GSTIN or Not added, totals', () => {
    renderWithProviders(
      <SalesRegisterPreview
        data={{
          ...base,
          filters: 'Mehta (MEHT)',
          rows: [
            {
              kind: 'bill',
              number: 'B-1',
              date: '2026-10-05',
              partyId: 'p1',
              party: 'Mehta (MEHT)',
              gstin: '27ABCDE1234F1Z5',
              siteCode: 'A',
              taxable: 1000,
              cgst: 90,
              sgst: 90,
              igst: 0,
              discount: 0,
              total: 1180,
            },
            {
              kind: 'credit',
              number: 'CN/1',
              date: '2026-10-25',
              partyId: 'p1',
              party: 'Mehta (MEHT)',
              gstin: '',
              siteCode: 'A',
              taxable: -100,
              cgst: -9,
              sgst: -9,
              igst: 0,
              discount: 0,
              total: -118,
              billNumber: 'B-1',
            },
          ],
          totals: { taxable: 900, cgst: 81, sgst: 81, igst: 0, discount: 0, total: 1062 },
        }}
      />
    );
    const table = screen.getByRole('table', { name: 'Sales register' });
    expect(within(table).getByRole('row', { name: /CN\/1/ })).toHaveTextContent('Credit note');
    expect(within(table).getByRole('row', { name: /CN\/1/ })).toHaveTextContent('Not added');
    expect(within(table).getByRole('row', { name: /^Total/ })).toHaveTextContent('₹1,062');
    expect(screen.getByText(/Oct 2026 · Mehta \(MEHT\)$/)).toBeInTheDocument();
  });

  it('sales register: empty period', () => {
    renderWithProviders(
      <SalesRegisterPreview
        data={{
          ...base,
          rows: [],
          totals: { taxable: 0, cgst: 0, sgst: 0, igst: 0, discount: 0, total: 0 },
        }}
      />
    );
    expect(screen.getByText('No invoices or notes in this period.')).toBeInTheDocument();
  });

  it('revenue breakdown: links parties and items, plain rows for months and extras', () => {
    const { unmount } = renderWithProviders(
      <RevenueBreakdownPreview
        data={{
          ...base,
          groupBy: 'item',
          rows: [
            { ...zero, key: 'i1', label: 'Prop', rent: 800, net: 800 },
            { ...zero, key: '~cartage', label: 'Cartage', cartage: 100, net: 100 },
          ],
          totals: { ...zero, rent: 800, cartage: 100, net: 900 },
        }}
      />
    );
    const table = screen.getByRole('table', { name: 'Revenue breakdown' });
    expect(within(table).getByRole('link', { name: 'Prop' })).toHaveAttribute(
      'href',
      '/inventory/i1'
    );
    expect(within(table).queryByRole('link', { name: 'Cartage' })).not.toBeInTheDocument();
    expect(within(table).getByRole('row', { name: /^Total/ })).toHaveTextContent('₹900');
    unmount();

    renderWithProviders(
      <RevenueBreakdownPreview
        data={{
          ...base,
          groupBy: 'party',
          rows: [{ ...zero, key: 'p1', label: 'Mehta (MEHT)', rent: 5, net: 5 }],
          totals: { ...zero, rent: 5, net: 5 },
        }}
      />
    );
    expect(screen.getByRole('link', { name: 'Mehta (MEHT)' })).toHaveAttribute(
      'href',
      '/parties/p1'
    );
  });

  it('revenue breakdown by month has no links; empty says so', () => {
    const { unmount } = renderWithProviders(
      <RevenueBreakdownPreview
        data={{
          ...base,
          groupBy: 'month',
          rows: [{ ...zero, key: '2026-10', label: 'Oct 2026', rent: 5, net: 5 }],
          totals: { ...zero, rent: 5, net: 5 },
        }}
      />
    );
    expect(screen.queryByRole('link', { name: 'Oct 2026' })).not.toBeInTheDocument();
    unmount();
    renderWithProviders(
      <RevenueBreakdownPreview data={{ ...base, groupBy: 'month', rows: [], totals: zero }} />
    );
    expect(screen.getByText('No revenue in this period.')).toBeInTheDocument();
  });

  it('collections: mode labels, on account, totals by mode', () => {
    renderWithProviders(
      <CollectionsPreview
        data={{
          ...base,
          rows: [
            {
              paymentId: 'pay1',
              date: '2026-10-12',
              partyId: 'p1',
              party: 'Mehta (MEHT)',
              siteCode: 'A',
              method: 'bank_transfer',
              reference: 'UTR1',
              billNumber: '',
              amount: 1000,
            },
          ],
          byMethod: [{ method: 'bank_transfer', count: 1, amount: 1000 }],
          total: 1000,
        }}
      />
    );
    const table = screen.getByRole('table', { name: 'Collections register' });
    const row = within(table).getByRole('row', { name: /UTR1/ });
    expect(row).toHaveTextContent('Bank transfer');
    expect(row).toHaveTextContent('On account');
    expect(
      within(row)
        .getAllByRole('link')
        .map(a => a.getAttribute('href'))
    ).toEqual(['/payments/pay1', '/parties/p1']);
    expect(screen.getByText('Bank transfer (1)')).toBeInTheDocument();
  });

  it('challan register: type, link, vehicle or Not added, totals', () => {
    renderWithProviders(
      <ChallanRegisterPreview
        data={{
          ...base,
          challanType: 'return',
          rows: [
            {
              challanId: 'c1',
              number: 'R-1',
              date: '2026-10-15',
              type: 'return',
              partyId: 'p1',
              party: 'Mehta (MEHT)',
              siteCode: 'B',
              quantity: 20,
              damaged: 2,
              vehicle: '',
              transporter: '',
              charges: 50,
            },
          ],
          totals: { delivered: 0, returned: 20, damaged: 2, charges: 50 },
        }}
      />
    );
    const table = screen.getByRole('table', { name: 'Challan register' });
    expect(within(table).getByRole('link', { name: 'R-1' })).toHaveAttribute(
      'href',
      '/challans/c1'
    );
    expect(within(table).getByRole('row', { name: /R-1/ })).toHaveTextContent('Return');
    expect(screen.getByText(/· Returns$/)).toBeInTheDocument();
  });

  it('cartage summary: groups and total row', () => {
    renderWithProviders(
      <CartageSummaryPreview
        data={{
          ...base,
          groupBy: 'vehicle',
          rows: [
            {
              key: 'MH12',
              label: 'MH 12',
              challans: 2,
              cartage: 500,
              loading: 100,
              unloading: 50,
              total: 650,
            },
          ],
          totals: { challans: 2, cartage: 500, loading: 100, unloading: 50, total: 650 },
        }}
      />
    );
    const table = screen.getByRole('table', { name: 'Cartage summary' });
    expect(within(table).getByRole('columnheader', { name: 'Vehicle' })).toBeInTheDocument();
    expect(within(table).getByRole('row', { name: /^Total/ })).toHaveTextContent('₹650');
    expect(screen.getByText(/by vehicle$/)).toBeInTheDocument();
  });
});
