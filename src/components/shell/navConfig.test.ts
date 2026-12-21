import { describe, expect, it } from 'vitest';
import { navGroups, sectionLabelFor } from './navConfig';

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
