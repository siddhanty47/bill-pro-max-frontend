import { describe, expect, it } from 'vitest';
import { previousLabel } from './previousLabel';

describe('previousLabel', () => {
  it('names Home, page titles and sections', () => {
    expect(previousLabel(undefined)).toBeUndefined();
    expect(previousLabel({ path: '/?panel=search', title: 'Acme' })).toBe('Home');
    expect(previousLabel({ path: '/parties/p1', title: 'Acme Builders' })).toBe('Acme Builders');
    expect(previousLabel({ path: '/bills?status=overdue' })).toBe('Bills');
    expect(previousLabel({ path: '/nowhere' })).toBeUndefined();
  });

  it('names the Menu and its Business screen, not the page they cover', () => {
    expect(previousLabel({ path: '/bills?status=sent&panel=menu', title: 'Bills' })).toBe('Menu');
    expect(previousLabel({ path: '/?panel=businesses' })).toBe('Business');
    expect(previousLabel({ path: '/bills?panel=search' })).toBe('Bills');
  });
});
