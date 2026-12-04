import { describe, expect, it } from 'vitest';
import { isReportType, reportUi, reportUiList } from './registry';

describe('report UI registry', () => {
  it('has an entry for each party statement', () => {
    expect(reportUiList().map(r => r.type)).toEqual([
      'party-ledger',
      'party-bills',
      'party-items',
      'party-aging',
    ]);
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

  it('names downloaded files by kind and period', () => {
    const params = { partyId: 'p1', from: '2026-04-01', to: '2026-04-30' };
    expect(reportUi['party-ledger'].fileName(params, 'pdf')).toBe(
      'ledger-statement-2026-04-01-2026-04-30.pdf'
    );
    expect(reportUi['party-aging'].fileName(params, 'csv')).toBe(
      'aging-statement-2026-04-01-2026-04-30.csv'
    );
  });
});
