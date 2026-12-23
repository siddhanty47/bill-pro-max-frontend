import { describe, expect, it } from 'vitest';
import { createActions } from './createActions';

describe('createActions', () => {
  it('lists every create action in grid order', () => {
    expect(createActions.map(a => a.id)).toEqual([
      'item',
      'party',
      'quotation',
      'delivery',
      'return',
      'transfer',
      'bill',
      'payment',
      'expense',
      'purchase',
      'employee',
      'invite',
    ]);
  });

  it('links each tile to a page that opens its form', () => {
    expect(createActions.map(a => a.to)).toEqual([
      '/inventory?new=item',
      '/parties?new=party',
      '/quotations/new',
      '/challans?new=delivery',
      '/challans?new=return',
      '/challans?new=transfer',
      '/bills?new=bill',
      '/transactions?new=payment',
      '/transactions?new=expense',
      '/purchases?new=purchase',
      '/team?new=employee',
      '/team?new=invite',
    ]);
  });

  it('gates the expense and employee tiles', () => {
    expect(createActions.filter(a => a.requires).map(a => [a.id, a.requires])).toEqual([
      ['expense', 'editMoney'],
      ['employee', 'manageEmployees'],
    ]);
  });
});
