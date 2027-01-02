import { describe, expect, it } from 'vitest';
import { mayOpen } from './pages';
import { accessOf } from './permissions';

describe('accessOf', () => {
  it.each([
    ['owner', true, true, true],
    ['manager', true, true, true],
    ['accountant', true, false, false],
    ['viewer', true, false, false],
    ['staff', false, false, true],
    ['employee', false, false, false],
  ] as const)('%s: money %s, manages %s, makes challans %s', (role, money, manages, challans) => {
    const a = accessOf(role);
    expect(a.seesMoney).toBe(money);
    expect(a.manages).toBe(manages);
    expect(a.can('create', 'challan')).toBe(challans);
  });

  it('only the owner owns, and nobody can do anything before the role is known', () => {
    expect(accessOf('owner').isOwner).toBe(true);
    expect(accessOf('manager').isOwner).toBe(false);
    expect(accessOf(undefined).can('read', 'party')).toBe(false);
  });

  it('gives a viewer nothing but reading', () => {
    const a = accessOf('viewer');
    for (const r of ['party', 'inventory', 'challan', 'bill', 'payment', 'report'] as const) {
      expect(a.can('read', r)).toBe(true);
      for (const act of ['create', 'update', 'delete'] as const) expect(a.can(act, r)).toBe(false);
    }
  });
});

describe('mayOpen', () => {
  const staff = accessOf('staff');
  const viewer = accessOf('viewer');

  it('keeps the yard out of every money page', () => {
    for (const path of [
      '/bills',
      '/bills/b1',
      '/bill-notes',
      '/transactions?new=payment',
      '/purchases',
      '/agreements/AG-1',
      '/quotations/q1',
      '/reports/sales-register',
      '/year-close',
      '/team',
      '/business',
      '/import/items',
    ])
      expect(mayOpen(staff, path), path).toBe(false);
    for (const path of ['/', '/challans/c1', '/inventory', '/parties/p1', '/profile', '/learn'])
      expect(mayOpen(staff, path), path).toBe(true);
  });

  it('lets a viewer read quotations but not open the form', () => {
    expect(mayOpen(viewer, '/quotations/q1')).toBe(true);
    expect(mayOpen(viewer, '/quotations/new')).toBe(false);
    expect(mayOpen(viewer, '/team')).toBe(false);
  });

  it('opens an address it does not know, which goes Home by itself', () => {
    expect(mayOpen(staff, '/nothing-here')).toBe(true);
  });
});
