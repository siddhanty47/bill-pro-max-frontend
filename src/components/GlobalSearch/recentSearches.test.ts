import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addRecentSearch, clearRecentSearches, getRecentSearches } from './recentSearches';

describe('recentSearches', () => {
  beforeEach(() => localStorage.clear());

  it('keeps newest first and drops case-insensitive duplicates', () => {
    addRecentSearch('Sharma');
    addRecentSearch('INV/7');
    addRecentSearch('sharma');
    expect(getRecentSearches()).toEqual(['sharma', 'INV/7']);
  });

  it('keeps at most 8', () => {
    for (let i = 1; i <= 10; i++) addRecentSearch(`q${i}`);
    expect(getRecentSearches()).toHaveLength(8);
    expect(getRecentSearches()[0]).toBe('q10');
  });

  it('ignores blank queries and trims', () => {
    addRecentSearch('   ');
    addRecentSearch('  mehta  ');
    expect(getRecentSearches()).toEqual(['mehta']);
  });

  it('clears', () => {
    addRecentSearch('x');
    clearRecentSearches();
    expect(getRecentSearches()).toEqual([]);
  });

  it('survives bad stored data', () => {
    localStorage.setItem('bpm.recentSearches', '{not json');
    expect(getRecentSearches()).toEqual([]);
    localStorage.setItem('bpm.recentSearches', '{"a":1}');
    expect(getRecentSearches()).toEqual([]);
  });

  describe('when storage refuses writes (Safari private mode, quota full)', () => {
    afterEach(() => vi.restoreAllMocks());

    it('adding and clearing never throw', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('QuotaExceededError');
      });
      expect(() => addRecentSearch('mehta')).not.toThrow();
      expect(() => clearRecentSearches()).not.toThrow();
    });
  });
});
