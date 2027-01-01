import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderWithProviders } from '../../../test/render';
import type { RentCheckData, YearEstimateData } from '../../../types';
import { RentCheckPreview } from './RentCheckPreview';
import { YearEstimatePreview } from './YearEstimatePreview';
import { fixToday } from '../../../test/today';

fixToday('2026-12-31T10:00:00Z');

const NOTE = 'Estimate for internal use. Not a tax invoice.';
const money = {
  calculated: 3500,
  billed: 1500,
  difference: 2000,
  gst: 630,
  totalWithGst: 4130,
  notes: 0,
};
const rentCheck = (over: Partial<RentCheckData> = {}): RentCheckData => ({
  business: { name: 'Patel Scaffold' },
  party: { partyId: 'p1', name: 'Mehta', code: 'MEHT' },
  period: { from: '2026-09-01', to: '2026-09-30' },
  sites: [
    {
      siteCode: 'A',
      lines: [
        {
          kind: 'rent',
          label: 'Prop',
          from: '2026-09-01',
          to: '2026-09-30',
          days: 30,
          quantity: 100,
          rate: 1,
          amount: 3000,
        },
        {
          kind: 'cartage',
          label: 'Cartage D-1',
          from: null,
          to: null,
          days: null,
          quantity: null,
          rate: null,
          amount: 500,
        },
      ],
      bills: [
        {
          billId: 'b1',
          billNumber: 'MEHT-A-0001',
          status: 'draft',
          from: '2026-09-16',
          to: '2026-09-30',
          amount: 1500,
          approx: true,
        },
      ],
      negativeStock: [],
      totals: money,
    },
  ],
  totals: money,
  ...over,
});

describe('rent check preview', () => {
  it('shows charges and bills side by side, and the difference', () => {
    renderWithProviders(<RentCheckPreview data={rentCheck()} />);
    const table = screen.getByRole('table', { name: 'Rent check' });
    const rent = within(table).getByText('Prop').closest('tr')!;
    expect(within(rent).getByText('₹3,000')).toBeInTheDocument();
    // Phones hide the period, days, qty and rate columns
    expect(within(rent).getByText('100 × 30 days × ₹1, 1 Sep – 30 Sep')).toBeInTheDocument();
    const link = within(table).getByRole('link', { name: 'MEHT-A-0001' });
    expect(link).toHaveAttribute('href', '/bills/b1');
    const bill = link.closest('tr')!;
    expect(within(bill).getByText('Draft')).toBeInTheDocument();
    expect(within(bill).getByText('Approx')).toBeInTheDocument();
    expect(within(bill).getByText('₹1,500')).toBeInTheDocument();
    expect(screen.getByText('Difference')).toBeInTheDocument();
    expect(screen.getByText('₹2,000')).toBeInTheDocument();
    expect(screen.getByText('₹4,130')).toBeInTheDocument();
    expect(screen.getByText(NOTE)).toBeInTheDocument();
    expect(screen.queryByText('Notes')).not.toBeInTheDocument();
  });

  it('names each site with its own total when there are several', () => {
    const [site] = rentCheck().sites;
    const other = { ...site, siteCode: 'B', bills: [], totals: { ...money, calculated: 777 } };
    renderWithProviders(
      <RentCheckPreview
        data={rentCheck({ sites: [site, other], totals: { ...money, notes: -250 } })}
      />
    );
    expect(screen.getByText('Total site B').closest('tr')).toHaveTextContent('₹777');
    expect(screen.getByText('-₹250')).toBeInTheDocument();
  });

  it('warns about days with more returned than delivered', () => {
    const [site] = rentCheck().sites;
    const negativeStock = [{ itemName: 'Prop', from: '2026-09-11', to: '2026-09-30', minQty: -30 }];
    renderWithProviders(
      <RentCheckPreview data={rentCheck({ sites: [{ ...site, negativeStock }] })} />
    );
    expect(screen.getByText('More returned than delivered')).toBeInTheDocument();
    expect(screen.getByText(/Prop at site A: 30 short, 11 Sep/)).toBeInTheDocument();
  });

  it('says when there is nothing to check', () => {
    renderWithProviders(<RentCheckPreview data={rentCheck({ sites: [] })} />);
    expect(screen.getByText('Nothing to check in these dates.')).toBeInTheDocument();
  });
});

const year = {
  billed: 24400,
  draft: 3000,
  notes: -400,
  earned: 1900,
  rest: 10200,
  estimate: 36100,
};
const yearEstimate = (over: Partial<YearEstimateData> = {}): YearEstimateData => ({
  business: { name: 'Patel Scaffold' },
  asOf: '2026-12-19',
  year: { from: '2026-04-01', to: '2027-03-31' },
  rows: [
    {
      partyId: 'p1',
      partyName: 'Mehta',
      partyCode: 'MEHT',
      siteCode: 'A',
      notBilledSince: '2026-12-01',
      approx: false,
      ...year,
    },
  ],
  totals: { ...year, estimate: 99999 },
  failed: [],
  ...over,
});

describe('year estimate preview', () => {
  it('shows the year, each site and since when it is not billed', () => {
    renderWithProviders(<YearEstimatePreview data={yearEstimate()} />);
    const table = screen.getByRole('table', { name: 'Year estimate' });
    const row = within(table).getByRole('link', { name: 'Mehta' }).closest('tr')!;
    expect(row).toHaveTextContent('₹36,100');
    expect(row).toHaveTextContent('1 Dec 2026');
    expect(screen.getAllByText('₹99,999')).toHaveLength(2);
    expect(screen.getByText('2026-27 · as of 19 Dec 2026 · before GST')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(NOTE.replace(/\./g, '\\.')))).toBeInTheDocument();
    expect(screen.queryByText('Some sites could not be estimated')).not.toBeInTheDocument();
    // The cards add up: notes are there when there are any
    expect(screen.getAllByText('Notes')).toHaveLength(2);
    expect(screen.queryByText('Approx')).not.toBeInTheDocument();
  });

  it('marks a site with approximate figures, and has no notes card without notes', () => {
    const [row] = yearEstimate().rows;
    renderWithProviders(
      <YearEstimatePreview
        data={yearEstimate({ rows: [{ ...row, approx: true }], totals: { ...year, notes: 0 } })}
      />
    );
    expect(screen.getByText('Approx')).toBeInTheDocument();
    expect(screen.getAllByText('Notes')).toHaveLength(1);
  });

  it('lists sites that could not be priced, even when nothing else shows', () => {
    const failed = [{ partyName: 'Sharma', siteCode: 'B', reason: 'Agreement not found' }];
    renderWithProviders(<YearEstimatePreview data={yearEstimate({ rows: [], failed })} />);
    expect(screen.getByText('Some sites could not be estimated')).toBeInTheDocument();
    expect(screen.getByText('Sharma, site B: Agreement not found')).toBeInTheDocument();
    expect(screen.getByText('No rent this year yet.')).toBeInTheDocument();
  });
});
