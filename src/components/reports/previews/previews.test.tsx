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

  it('material on rent as a matrix: party + site rows, item columns, totals both ways', () => {
    renderWithProviders(
      <MaterialOnRentPreview
        data={{
          business,
          asOf: '2026-11-30',
          groupBy: 'matrix',
          filters: {},
          rows: [
            row({}),
            row({ itemId: 'i2', itemCode: 'CH', itemName: 'Chali', quantity: 10 }),
            row({ siteCode: 'B', quantity: 5 }),
          ],
          totalQuantity: 55,
        }}
      />
    );
    const table = screen.getByRole('table', { name: 'Material on rent' });
    const headers = within(table)
      .getAllByRole('columnheader')
      .map(h => h.textContent);
    expect(headers).toEqual(['Party', 'Site', 'Chali', 'Prop', 'Total']);
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map(r => [...r.querySelectorAll('td')].map(c => c.textContent))).toEqual([
      ['Mehta (MEHT)', 'A', '10', '40', '50'],
      ['Mehta (MEHT)', 'B', '', '5', '5'],
      ['Total on rent', '10', '45', '55'],
    ]);
    expect(
      screen.getByRole('region', { name: 'Material on rent, party by item' })
    ).toBeInTheDocument();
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
              paidOut: 0,
              closing: 650,
            },
            {
              partyId: 'p2',
              code: 'BOLT',
              name: 'Bolt',
              opening: 0,
              billed: 400,
              notes: 0,
              received: 0,
              paidOut: 0,
              closing: 400,
            },
          ],
          totals: {
            opening: 1000,
            billed: 400,
            notes: -50,
            received: 300,
            paidOut: 0,
            closing: 1050,
          },
        }}
      />
    );
    const table = screen.getByRole('table', { name: 'Outstanding summary' });
    expect(within(table).queryByRole('columnheader', { name: 'Last payment' })).toBeNull();
    expect(within(table).queryByRole('columnheader', { name: 'Paid out' })).toBeNull();
    expect(within(table).getByRole('row', { name: /Bolt/ })).toHaveTextContent('₹400');
    expect(within(table).getAllByText(/−₹50|-₹50/).length).toBeGreaterThan(0);
  });

  it('outstanding summary: a paid out column and card once the period has a payout', () => {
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
              opening: 0,
              billed: 1000,
              notes: 0,
              received: 1500,
              paidOut: 500,
              closing: 0,
            },
          ],
          totals: { opening: 0, billed: 1000, notes: 0, received: 1500, paidOut: 500, closing: 0 },
        }}
      />
    );
    const table = screen.getByRole('table', { name: 'Outstanding summary' });
    expect(within(table).getByRole('columnheader', { name: 'Paid out' })).toBeInTheDocument();
    expect(within(table).queryByRole('columnheader', { name: 'Purchases' })).toBeNull();
    expect(within(table).getByRole('row', { name: /Acme/ })).toHaveTextContent('₹500');
    expect(screen.getByText('Paid out', { selector: ':not(th)' })).toBeInTheDocument();
  });

  it('adds a purchases column when something was bought', () => {
    const row = { opening: 0, billed: 0, notes: 0, received: 0, paidOut: 0, closing: -300 };
    renderWithProviders(
      <OutstandingSummaryPreview
        data={{
          business,
          period: { from: '2026-04-01', to: '2026-09-30' },
          parties: [
            { partyId: 'p1', code: 'A', name: 'Azad', ...row, purchases: 300 },
            { partyId: 'p2', code: 'B', name: 'Old', ...row },
          ],
          totals: { ...row, purchases: 300 },
        }}
      />
    );
    const table = screen.getByRole('table', { name: 'Outstanding summary' });
    const at = within(table)
      .getAllByRole('columnheader')
      .findIndex(h => h.textContent === 'Purchases');
    const cells = within(table)
      .getAllByRole('row')
      .slice(1)
      .map(r => within(r).getAllByRole('cell')[at].textContent);
    expect(cells).toEqual(['₹300', '₹0', '₹300']);
  });
});
