import { describe, expect, it, vi } from 'vitest';
import { isReportType, reportUi, reportUiList } from './registry';

describe('report UI registry', () => {
  it('has an entry for every report type', () => {
    expect(reportUiList().map(r => r.type)).toEqual([
      'party-ledger',
      'party-bills',
      'party-items',
      'party-aging',
      'rent-check',
      'stock-summary',
      'material-on-rent',
      'receivables-aging',
      'outstanding-summary',
      'sales-register',
      'revenue-breakdown',
      'year-estimate',
      'collections-register',
      'challan-register',
      'cartage-summary',
      'deposits-held',
    ]);
    expect(reportUi['deposits-held']).toMatchObject({
      title: 'Deposits held',
      category: 'payments',
    });
    expect(reportUi['deposits-held'].missing({})).toEqual([]);
    expect(reportUi['deposits-held'].fileName({}, 'pdf')).toMatch(
      /^deposits-held-\d{4}-\d{2}-\d{2}\.pdf$/
    );
    expect(reportUi['party-ledger'].title).toBe('Party ledger');
    expect(reportUi['party-aging'].category).toBe('parties');
  });

  it('recognises report types', () => {
    expect(isReportType('party-bills')).toBe(true);
    expect(isReportType('nope')).toBe(false);
    expect(isReportType('toString')).toBe(false);
  });

  it('lists the missing required filters in form order', () => {
    expect(reportUi['party-ledger'].missing({})).toEqual(['Party', 'From date', 'To date']);
    expect(reportUi['party-ledger'].missing({ partyId: 'p1', from: '2026-04-01' })).toEqual([
      'To date',
    ]);
    expect(
      reportUi['party-items'].missing({ partyId: 'p1', from: '2026-04-01', to: '2026-04-30' })
    ).toEqual([]);
  });

  it('rent check needs a party and dates; year estimate a day', () => {
    const period = { from: '2026-09-01', to: '2026-12-19' };
    expect(reportUi['rent-check'].missing({})).toEqual(['Party', 'From date', 'To date']);
    expect(reportUi['rent-check'].missing({ partyId: 'p1', ...period })).toEqual([]);
    expect(reportUi['rent-check'].fileName(period, 'xlsx')).toBe(
      'rent-check-2026-09-01-2026-12-19.xlsx'
    );
    expect(reportUi['year-estimate'].missing({})).toEqual(['As of date']);
    expect(reportUi['year-estimate'].fileName({ asOf: '2026-12-19' }, 'pdf')).toBe(
      'year-estimate-2026-12-19.pdf'
    );
    expect(reportUi['year-estimate'].formats).toEqual(['pdf', 'csv', 'xlsx']);
  });

  it('names downloaded files by kind and period', () => {
    const params = { partyId: 'p1', from: '2026-04-01', to: '2026-04-30' };
    expect(reportUi['party-ledger'].fileName(params, 'pdf')).toBe(
      'ledger-statement-2026-04-01-2026-04-30.pdf'
    );
    expect(reportUi['party-aging'].fileName(params, 'csv')).toBe(
      'aging-statement-2026-04-01-2026-04-30.csv'
    );
  });

  it('business-wide reports default their dates and name files by them', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 4, 10));
    try {
      expect(reportUi['material-on-rent'].defaults?.()).toEqual({
        asOf: '2026-12-04',
        groupBy: 'item',
      });
      expect(reportUi['receivables-aging'].defaults?.()).toEqual({ asOf: '2026-12-04' });
      expect(reportUi['outstanding-summary'].defaults?.()).toEqual({
        from: '2026-04-01',
        to: '2026-12-04',
      });
      expect(reportUi['rent-check'].defaults?.()).toEqual({ from: '2026-04-01', to: '2026-12-04' });
      expect(reportUi['year-estimate'].defaults?.()).toEqual({ asOf: '2026-12-04' });
      expect(reportUi['stock-summary'].missing({})).toEqual([]);
      expect(reportUi['stock-summary'].fileName({}, 'csv')).toBe('stock-summary-2026-12-04.csv');
    } finally {
      vi.useRealTimers();
    }
    expect(reportUi['material-on-rent'].missing({})).toEqual(['As of date']);
    expect(reportUi['outstanding-summary'].missing({ from: '2026-04-01' })).toEqual(['To date']);
    expect(reportUi['receivables-aging'].fileName({ asOf: '2026-11-30' }, 'pdf')).toBe(
      'receivables-aging-2026-11-30.pdf'
    );
    expect(reportUi['material-on-rent'].fileName({ asOf: '2026-11-30' }, 'pdf')).toBe(
      'material-on-rent-2026-11-30.pdf'
    );
    expect(
      reportUi['outstanding-summary'].fileName({ from: '2026-04-01', to: '2026-11-30' }, 'csv')
    ).toBe('outstanding-summary-2026-04-01-2026-11-30.csv');
  });

  it('registers default to this FY so far, with their group by, and name files by period', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 4, 10));
    try {
      expect(reportUi['sales-register'].defaults?.()).toEqual({
        from: '2026-04-01',
        to: '2026-12-04',
      });
      expect(reportUi['revenue-breakdown'].defaults?.()).toMatchObject({ groupBy: 'month' });
      expect(reportUi['cartage-summary'].defaults?.()).toMatchObject({ groupBy: 'party' });
    } finally {
      vi.useRealTimers();
    }
    expect(reportUi['challan-register'].missing({ from: '2026-04-01' })).toEqual(['To date']);
    expect(
      reportUi['collections-register'].fileName({ from: '2026-04-01', to: '2026-11-30' }, 'csv')
    ).toBe('collections-register-2026-04-01-2026-11-30.csv');
    expect(reportUi['sales-register'].category).toBe('sales');
    expect(reportUi['cartage-summary'].category).toBe('challans');
  });
});
