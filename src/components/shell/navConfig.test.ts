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
});
