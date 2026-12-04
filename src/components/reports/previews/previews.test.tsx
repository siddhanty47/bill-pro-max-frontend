import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderWithProviders } from '../../../test/render';
import { StockSummaryPreview } from './StockSummaryPreview';
import { MaterialOnRentPreview } from './MaterialOnRentPreview';
import { ReceivablesAgingPreview } from './ReceivablesAgingPreview';
import { OutstandingSummaryPreview } from './OutstandingSummaryPreview';
import type { RentRow } from '../../../types';

const business = { name: 'Patel Scaffold' };

describe('business report previews', () => {
  it('stock summary: one row per item, totals, links to the item', () => {
    renderWithProviders(
      <StockSummaryPreview
        data={{
          business,
          asOf: '2026-12-04T10:00:00.000Z',
          category: 'Props',
          items: [
            {
              itemId: 'i1',
              code: 'PR',
              name: 'Prop',
              category: 'Props',
              unit: 'pcs',
              owned: 500,
              onRent: 520,
              inYard: -20,
              damaged: 3,
              lost: 2,
            },
          ],
          totals: { owned: 500, onRent: 520, inYard: -20, damaged: 3, lost: 2 },
        }}
      />
    );
    const table = screen.getByRole('table', { name: 'Stock summary' });
    expect(within(table).getByRole('link', { name: 'Prop' })).toHaveAttribute(
      'href',
      '/inventory/i1'
    );
    expect(within(table).getAllByText('-20')).toHaveLength(2);
    expect(screen.getByText(/As of .* · Props$/)).toBeInTheDocument();
  });

  it('stock summary: empty list says so', () => {
    renderWithProviders(
      <StockSummaryPreview
        data={{
          business,
          asOf: '2026-12-04',
          items: [],
          totals: { owned: 0, onRent: 0, inYard: 0, damaged: 0, lost: 0 },
        }}
      />
    );
    expect(screen.getByText('No items.')).toBeInTheDocument();
  });

  const row = (over: Partial<RentRow>): RentRow => ({
    partyId: 'p1',
    partyCode: 'MEHT',
    partyName: 'Mehta',
    siteCode: 'A',
    itemId: 'i1',
    itemCode: 'PR',
    itemName: 'Prop',
    unit: 'pcs',
    quantity: 40,
    ...over,
  });

  it('material on rent by item: item heading, party + site rows, negative flagged', () => {
    renderWithProviders(
      <MaterialOnRentPreview
        data={{
          business,
          asOf: '2026-11-30',
          groupBy: 'item',
          filters: { party: 'Mehta (MEHT)' },
          rows: [row({}), row({ siteCode: 'B', quantity: -5 })],
          totalQuantity: 35,
        }}
      />
    );
    const table = screen.getByRole('table', { name: 'Material on rent' });
    expect(within(table).getByRole('link', { name: 'Prop (PR)' })).toBeInTheDocument();
    expect(within(table).getAllByRole('link', { name: 'Mehta (MEHT)' })).toHaveLength(2);
    expect(screen.getByText('Some counts are below zero')).toBeInTheDocument();
    expect(screen.getByText(/As of .* · Mehta \(MEHT\)$/)).toBeInTheDocument();
  });

  it('material on rent by party: party heading, site + item rows; empty says so', () => {
    const { unmount } = renderWithProviders(
      <MaterialOnRentPreview
        data={{
          business,
          asOf: '2026-11-30',
          groupBy: 'party',
          filters: {},
          rows: [row({})],
          totalQuantity: 40,
        }}
      />
    );
    const table = screen.getByRole('table', { name: 'Material on rent' });
    expect(within(table).getByRole('columnheader', { name: 'Item' })).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'Mehta (MEHT)' })).toBeInTheDocument();
    unmount();
    renderWithProviders(
      <MaterialOnRentPreview
        data={{
          business,
          asOf: '2026-11-30',
          groupBy: 'party',
          filters: {},
          rows: [],
          totalQuantity: 0,
        }}
      />
    );
    expect(screen.getByText('Nothing on rent.')).toBeInTheDocument();
  });

  it('receivables aging: a row per party with buckets and totals', () => {
    renderWithProviders(
      <ReceivablesAgingPreview
        data={{
          business,
          asOf: '2026-10-01',
          parties: [
            {
              partyId: 'p1',
              code: 'ACME',
              name: 'Acme',
              current: 0,
              days31_60: 0,
              days61_90: 0,
              days90Plus: 700,
              total: 700,
            },
          ],
          totals: { current: 0, days31_60: 0, days61_90: 0, days90Plus: 700, total: 700 },
        }}
      />
    );
    const table = screen.getByRole('table', { name: 'Receivables aging' });
    const acme = within(table).getByRole('row', { name: /Acme/ });
    expect(acme).toHaveTextContent('₹700');
    expect(within(acme).getByRole('link', { name: 'Acme' })).toHaveAttribute('href', '/parties/p1');
  });

  it('outstanding summary: signed notes, last payment or Not added', () => {
    renderWithProviders(
      <OutstandingSummaryPreview
        data={{
          business,
          period: { from: '2026-04-01', to: '2026-09-30' },
          parties: [
            {
              partyId: 'p1',
              code: 'ACME',
              name: 'Acme',
              opening: 1000,
              billed: 0,
              notes: -50,
              received: 300,
              closing: 650,
              lastPaymentDate: '2026-06-10T00:00:00.000Z',
            },
            {
              partyId: 'p2',
              code: 'BOLT',
              name: 'Bolt',
              opening: 0,
              billed: 400,
              notes: 0,
              received: 0,
              closing: 400,
              lastPaymentDate: null,
            },
          ],
          totals: { opening: 1000, billed: 400, notes: -50, received: 300, closing: 1050 },
        }}
      />
    );
    const table = screen.getByRole('table', { name: 'Outstanding summary' });
    expect(within(table).getByRole('row', { name: /Acme/ })).toHaveTextContent('10 Jun 2026');
    expect(within(table).getByRole('row', { name: /Bolt/ })).toHaveTextContent('Not added');
    expect(within(table).getAllByText(/−₹50|-₹50/).length).toBeGreaterThan(0);
  });
});
