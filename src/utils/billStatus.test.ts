import { describe, expect, it } from 'vitest';
import { canChangeStatus, isIssued } from './billStatus';
import type { Bill } from '../types';

type BillStatus = Bill['status'];
const ALL: BillStatus[] = ['draft', 'sent', 'partial', 'paid', 'overdue', 'cancelled'];
const targets = (from: BillStatus) => ALL.filter(to => canChangeStatus(from, to));

describe('billStatus', () => {
  it('treats everything but draft and cancelled as issued', () => {
    expect(isIssued({ status: 'draft' })).toBe(false);
    expect(isIssued({ status: 'cancelled' })).toBe(false);
    expect(isIssued({ status: 'overdue' })).toBe(true);
  });

  it('lets a draft be sent or cancelled only', () => {
    expect(targets('draft')).toEqual(['sent', 'cancelled']);
  });

  it('never moves an issued bill by hand (paid status follows its payments)', () => {
    expect(targets('sent')).toEqual([]);
    expect(targets('paid')).toEqual([]);
    expect(targets('overdue')).toEqual([]);
  });

  it('allows nothing from a cancelled bill', () => {
    expect(targets('cancelled')).toEqual([]);
  });
});
