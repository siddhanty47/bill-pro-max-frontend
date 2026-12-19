import { describe, expect, it } from 'vitest';
import type { Agreement, Bill } from '../types';
import { fyStartIso } from './params';
import { rentCheckLink } from './rentCheckLink';

const bill = (
  agreementId: string,
  start: string,
  end: string,
  status: Bill['status'] = 'sent'
) => ({
  agreementId,
  status,
  billingPeriod: { start: `${start}T00:00:00.000Z`, end: `${end}T00:00:00.000Z` },
});
const agreement = (
  agreementId: string,
  siteCode: string,
  startDate = '2026-04-01',
  status = 'active'
) => ({ agreementId, siteCode, status, startDate: `${startDate}T00:00:00.000Z` }) as Agreement;
const from = (bills: ReturnType<typeof bill>[], agreements: Agreement[]) =>
  rentCheckLink({ partyId: 'p1', bills, agreements, today: '2026-12-19' }).params?.from;

describe('rentCheckLink', () => {
  it('starts the day after the last bill and runs to today', () => {
    expect(
      rentCheckLink({
        partyId: 'p1',
        bills: [bill('A1', '2026-11-01', '2026-11-30'), bill('A1', '2026-10-01', '2026-10-31')],
        agreements: [agreement('A1', 'X')],
        today: '2026-12-19',
      })
    ).toEqual({
      type: 'rent-check',
      label: 'Rent check',
      params: { partyId: 'p1', from: '2026-12-01', to: '2026-12-19' },
    });
  });

  it('starts at the agreement when never billed', () => {
    expect(from([], [agreement('A2', 'X', '2026-09-10'), agreement('A1', 'X', '2026-06-05')])).toBe(
      '2026-06-05'
    );
  });

  it('checks the last bill itself when it already reaches today', () => {
    expect(from([bill('A1', '2026-12-01', '2026-12-31')], [agreement('A1', 'X')])).toBe(
      '2026-12-01'
    );
  });

  it('ignores cancelled bills', () => {
    expect(
      from(
        [
          bill('A1', '2026-10-01', '2026-10-31'),
          bill('A1', '2026-11-01', '2026-11-30', 'cancelled'),
        ],
        [agreement('A1', 'X')]
      )
    ).toBe('2026-11-01');
  });

  it('takes the earliest start of several sites', () => {
    expect(
      from(
        [bill('A1', '2026-11-01', '2026-11-30'), bill('B1', '2026-08-01', '2026-08-31')],
        [agreement('A1', 'X'), agreement('B1', 'Y')]
      )
    ).toBe('2026-09-01');
  });

  it('leaves closed sites out while another site is active', () => {
    expect(
      from(
        [bill('A1', '2026-11-01', '2026-11-30'), bill('B1', '2024-05-01', '2024-05-31')],
        [agreement('A1', 'X'), agreement('B1', 'Y', '2024-04-01', 'expired')]
      )
    ).toBe('2026-12-01');
    expect(
      from(
        [bill('B1', '2024-05-01', '2024-05-31')],
        [agreement('B1', 'Y', '2024-04-01', 'expired')]
      )
    ).toBe('2024-06-01');
  });

  it('falls back to the financial year when there is nothing to start from', () => {
    expect(from([], [])).toBe(fyStartIso());
    expect(from([], [agreement('A1', 'X', '2027-01-05')])).toBe(fyStartIso());
  });
});
