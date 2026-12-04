import { describe, expect, it } from 'vitest';
import {
  fyStartIso,
  isoDay,
  paramsFromSearch,
  paramsToSearch,
  reportUrl,
  scopeValue,
  withScope,
} from './params';

describe('report params', () => {
  it('reads params from a query string and drops empty values', () => {
    const sp = new URLSearchParams('partyId=p1&from=2026-04-01&to=&run=1');
    expect(paramsFromSearch(sp)).toEqual({ partyId: 'p1', from: '2026-04-01' });
  });

  it('round-trips through the query string without empty values', () => {
    const params = { partyId: 'p1', from: '2026-04-01', siteCode: '' };
    expect(paramsToSearch(params).toString()).toBe('partyId=p1&from=2026-04-01');
    expect(paramsFromSearch(paramsToSearch(params))).toEqual({ partyId: 'p1', from: '2026-04-01' });
  });

  it('maps the scope to one select value', () => {
    expect(scopeValue({ partyId: 'p1' })).toBe('');
    expect(scopeValue({ siteCode: 'S1' })).toBe('site:S1');
    expect(scopeValue({ agreementId: 'AG-1' })).toBe('agreement:AG-1');
  });

  it('sets exactly one scope key', () => {
    const base = { partyId: 'p1', siteCode: 'S1' };
    expect(withScope(base, 'agreement:AG-1')).toEqual({ partyId: 'p1', agreementId: 'AG-1' });
    expect(withScope({ partyId: 'p1', agreementId: 'AG-1' }, 'site:S2')).toEqual({
      partyId: 'p1',
      siteCode: 'S2',
    });
    expect(withScope(base, '')).toEqual({ partyId: 'p1' });
  });

  it('formats days and the financial year start', () => {
    expect(isoDay(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(fyStartIso(new Date(2026, 2, 31))).toBe('2025-04-01');
    expect(fyStartIso(new Date(2026, 3, 1))).toBe('2026-04-01');
  });

  it('builds report deep links, with or without run', () => {
    expect(reportUrl('receivables-aging', { asOf: '2026-11-30' })).toBe(
      '/reports/receivables-aging?asOf=2026-11-30&run=1'
    );
    expect(reportUrl('stock-summary', {}, false)).toBe('/reports/stock-summary');
  });
});
