import { describe, expect, it } from 'vitest';
import { fyTotals, monthTotals } from './fyTotals';
import type { Payment } from '../../types';

const pay = (type: 'receivable' | 'payable', amount: number, date: string, status = 'completed') =>
  ({
    _id: date + amount,
    type,
    amount,
    date,
    status,
    partyId: 'p1',
    method: 'cash',
  }) as unknown as Payment;

// 21 Dec 2026, noon IST: financial year 1 Apr 2026 – 31 Mar 2027
const NOW = new Date('2026-12-21T06:30:00.000Z');

describe('fyTotals', () => {
  it('adds completed payments received and paid out in this financial year', () => {
    const totals = fyTotals(
      [
        pay('receivable', 1000, '2026-05-04T00:00:00.000Z'),
        pay('receivable', 500.5, '2026-12-20T00:00:00.000Z'),
        pay('payable', 300, '2026-06-01T00:00:00.000Z'),
      ],
      NOW
    );
    expect(totals).toEqual({ received: 1500.5, paidOut: 300, net: 1200.5 });
  });

  it('leaves out payments that are not completed', () => {
    const totals = fyTotals(
      [
        pay('receivable', 1000, '2026-05-04T00:00:00.000Z', 'pending'),
        pay('payable', 300, '2026-06-01T00:00:00.000Z', 'failed'),
      ],
      NOW
    );
    expect(totals).toEqual({ received: 0, paidOut: 0, net: 0 });
  });

  it('uses the IST day: 1 April 00:00 IST is in, 31 March 23:59 IST is out', () => {
    const totals = fyTotals(
      [
        pay('receivable', 10, '2026-03-31T18:30:00.000Z'), // 1 Apr 2026 00:00 IST
        pay('receivable', 99, '2026-03-31T18:29:00.000Z'), // 31 Mar 2026 23:59 IST
        pay('payable', 7, '2027-03-31T18:29:00.000Z'), // 31 Mar 2027 23:59 IST, still this year
        pay('payable', 5, '2027-03-31T18:30:00.000Z'), // 1 Apr 2027 IST, next year
      ],
      NOW
    );
    expect(totals).toEqual({ received: 10, paidOut: 7, net: 3 });
  });

  it('in January to March counts from 1 April of the year before', () => {
    const totals = fyTotals(
      [
        pay('receivable', 40, '2026-04-10T00:00:00.000Z'),
        pay('receivable', 1, '2025-12-10T00:00:00.000Z'),
      ],
      new Date('2027-02-01T06:30:00.000Z')
    );
    expect(totals.received).toBe(40);
  });

  it('shows a loss as a negative net, without float noise', () => {
    const totals = fyTotals(
      [
        pay('receivable', 0.1, '2026-05-01T00:00:00.000Z'),
        pay('payable', 0.3, '2026-05-01T00:00:00.000Z'),
      ],
      NOW
    );
    expect(totals.net).toBe(-0.2);
  });
});

describe('monthTotals', () => {
  it('compares this IST month with last, counting every completed payment, purchase payments too', () => {
    const totals = monthTotals(
      [
        pay('receivable', 1000, '2026-12-03T00:00:00.000Z'),
        pay('receivable', 400, '2026-11-30T18:30:00.000Z'), // 1 Dec 00:00 IST
        pay('receivable', 800, '2026-11-15T00:00:00.000Z'),
        pay('receivable', 9, '2026-12-04T00:00:00.000Z', 'pending'),
        { ...pay('payable', 500, '2026-12-05T00:00:00.000Z'), purchaseId: 'pur1' } as Payment,
        pay('payable', 250, '2026-11-20T00:00:00.000Z'),
        pay('payable', 7, '2026-10-20T00:00:00.000Z'),
      ],
      NOW
    );
    expect(totals).toEqual({
      received: { value: 1400, previous: 800 },
      paidOut: { value: 500, previous: 250 },
    });
  });

  it('in January compares with December of the year before', () => {
    const totals = monthTotals(
      [
        pay('payable', 30, '2027-01-02T00:00:00.000Z'),
        pay('payable', 20, '2026-12-31T00:00:00.000Z'),
      ],
      new Date('2027-01-10T06:30:00Z')
    );
    expect(totals.paidOut).toEqual({ value: 30, previous: 20 });
  });
});

describe('entries that move no money in or out of the business', () => {
  it('leave transfers and owner money out of the year and month totals', () => {
    const rows = [
      pay('receivable', 1000, '2026-12-20T00:00:00.000Z'),
      { ...pay('payable', 500, '2026-12-20T00:00:00.000Z'), kind: 'transfer' },
      { ...pay('receivable', 50000, '2026-12-20T00:00:00.000Z'), kind: 'owner_money' },
      { ...pay('payable', 300, '2026-12-20T00:00:00.000Z'), kind: 'expense' },
    ] as Payment[];
    expect(fyTotals(rows, NOW)).toEqual({ received: 1000, paidOut: 300, net: 700 });
    expect(monthTotals(rows, NOW)).toEqual({
      received: { value: 1000, previous: 0 },
      paidOut: { value: 300, previous: 0 },
    });
  });
});
