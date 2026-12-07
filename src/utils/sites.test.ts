import { describe, expect, it } from 'vitest';
import { agreementSite, siteLabel } from './sites';

describe('siteLabel', () => {
  const sites = [
    { code: 'BISRAKH', address: 'Plot 12, Sector 4, Greater Noida' },
    { code: 'EMPTY', address: '  ' },
  ];

  it('joins the site code and full address', () => {
    expect(siteLabel('BISRAKH', sites)).toBe('BISRAKH — Plot 12, Sector 4, Greater Noida');
  });

  it('falls back to the code when the site or its address is missing', () => {
    expect(siteLabel('GONE', sites)).toBe('GONE');
    expect(siteLabel('EMPTY', sites)).toBe('EMPTY');
    expect(siteLabel('BISRAKH', undefined)).toBe('BISRAKH');
  });
});

describe('agreementSite', () => {
  const party = {
    sites: [
      { code: 'BISRAKH', address: ' Plot 12, Sector 4, Greater Noida ' },
      { code: 'EMPTY', address: '' },
    ],
    agreements: [
      { agreementId: 'AG-1', siteCode: 'BISRAKH' },
      { agreementId: 'AG-2', siteCode: 'EMPTY' },
      { agreementId: 'AG-3', siteCode: 'GONE' },
    ],
  };

  it("finds the agreement's site and trims its address", () => {
    expect(agreementSite(party, 'AG-1')).toEqual({
      code: 'BISRAKH',
      address: 'Plot 12, Sector 4, Greater Noida',
    });
  });

  it('gives the code alone when the address is blank or the site is missing', () => {
    expect(agreementSite(party, 'AG-2')).toEqual({ code: 'EMPTY' });
    expect(agreementSite(party, 'AG-3')).toEqual({ code: 'GONE' });
  });

  it('is undefined for an unknown party or agreement', () => {
    expect(agreementSite(undefined, 'AG-1')).toBeUndefined();
    expect(agreementSite(party, 'AG-9')).toBeUndefined();
    expect(agreementSite(party, undefined)).toBeUndefined();
  });
});
