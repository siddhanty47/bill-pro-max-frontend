import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useAssistantMode } from './useAssistantMode';
import { PHONE_QUERY } from './useMediaQuery';

function stubPhone(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: query === PHONE_QUERY ? matches : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  );
}

describe('useAssistantMode', () => {
  beforeEach(() => localStorage.removeItem('bpm.assistantMode'));
  afterEach(() => vi.unstubAllGlobals());

  it('defaults classic', () => {
    expect(renderHook(() => useAssistantMode()).result.current[0]).toBe('classic');
  });

  it('persists ai', () => {
    const { result } = renderHook(() => useAssistantMode());
    act(() => result.current[1]('ai'));
    expect(result.current[0]).toBe('ai');
    expect(localStorage.getItem('bpm.assistantMode')).toBe('ai');
    expect(renderHook(() => useAssistantMode()).result.current[0]).toBe('ai');
  });

  it('ignores an unknown stored value', () => {
    localStorage.setItem('bpm.assistantMode', 'weird');
    expect(renderHook(() => useAssistantMode()).result.current[0]).toBe('classic');
  });

  it('forced classic on phone width', () => {
    localStorage.setItem('bpm.assistantMode', 'ai');
    stubPhone(true);
    expect(renderHook(() => useAssistantMode()).result.current[0]).toBe('classic');
  });
});
