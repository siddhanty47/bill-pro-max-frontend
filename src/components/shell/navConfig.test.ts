import { describe, expect, it } from 'vitest';
import { menuCount, navGroups, sectionLabelFor } from './navConfig';

describe('navConfig', () => {
  it('keeps the sidebar groups', () => {
    expect(navGroups.map(g => g.label)).toEqual([undefined, 'Yard', 'Paperwork', 'Business']);
  });

  it.each([
    ['/', 'Dashboard'],
    ['/bills', 'Bills'],
    ['/bills/abc', 'Bills'],
    ['/bill-notes', 'Notes'],
    ['/bill-notes/n1', 'Notes'],
    ['/business', null],
    ['/quotations/new', null],
  ])('sectionLabelFor(%s) → %s', (path, label) => {
    expect(sectionLabelFor(path)).toBe(label);
  });

  it('Bills shows overdue first, then sites not billed last month', () => {
    const bills = navGroups.flatMap(g => g.items).find(i => i.path === '/bills')!;
    expect(bills.count!({ overdueBills: 2, notBilledLastMonth: 3 })).toMatchObject({
      value: 2,
      tone: 'danger',
    });
    expect(bills.count!({ overdueBills: 0, notBilledLastMonth: 3 })).toEqual({
      value: 3,
      label: 'to bill',
      description: 'sites not billed last month',
    });
    expect(bills.count!({ overdueBills: 0 })).toMatchObject({ value: 0 });
  });
});

describe('menuCount', () => {
  it('shows nothing for a missing or zero count', () => {
    expect(menuCount(undefined)).toBeNull();
    expect(menuCount({ value: 0 })).toBeNull();
    expect(menuCount({})).toBeNull();
  });

  it('shows a plain count as a muted number', () => {
    expect(menuCount({ value: 38 })).toEqual({
      text: '38',
      number: '38',
      word: undefined,
      tone: 'muted',
    });
  });

  it('words overdue bills in danger and unbilled sites in warning', () => {
    expect(menuCount({ value: 170, label: 'overdue', tone: 'danger' })).toMatchObject({
      text: '170 overdue',
      tone: 'danger',
    });
    expect(menuCount({ value: 4, label: 'to bill' })).toMatchObject({
      text: '4 to bill',
      tone: 'warning',
    });
  });

  it('pluralises drafts', () => {
    expect(menuCount({ value: 1, label: 'draft' })).toMatchObject({
      text: '1 draft',
      tone: 'muted',
    });
    expect(menuCount({ value: 3, label: 'draft' })).toMatchObject({
      text: '3 drafts',
      tone: 'muted',
    });
  });

  it('caps big counts at 999+', () => {
    expect(menuCount({ value: 1200 })?.text).toBe('999+');
    expect(menuCount({ value: 1200, label: 'overdue', tone: 'danger' })?.text).toBe('999+ overdue');
  });

  it('gives each group its menu tint', () => {
    expect(navGroups.map(g => g.tint)).toEqual(['accent', 'teal', 'blue', 'amber']);
  });
});
