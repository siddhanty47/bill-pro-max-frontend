import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useLastAccount } from './useLastAccount';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('useLastAccount', () => {
  it('reads and remembers the last account per business', () => {
    localStorage.setItem('bpm:lastAccount:b1', 'a1');
    const { result } = renderHook(() => useLastAccount('b1'));
    expect(result.current[0]).toBe('a1');
    act(() => result.current[1]('a2'));
    expect(result.current[0]).toBe('a2');
    expect(localStorage.getItem('bpm:lastAccount:b1')).toBe('a2');
  });

  it('never throws when storage is blocked or full', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    const { result } = renderHook(() => useLastAccount('b1'));
    expect(result.current[0]).toBeUndefined();
    expect(() => act(() => result.current[1]('a2'))).not.toThrow();
    expect(result.current[0]).toBe('a2');
  });
});
