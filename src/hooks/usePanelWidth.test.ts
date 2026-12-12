import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { usePanelWidth } from './usePanelWidth';

const opts = { defaultValue: 400, min: 320, max: 640 };

describe('usePanelWidth', () => {
  beforeEach(() => localStorage.clear());

  it('starts at the default', () => {
    const { result } = renderHook(() => usePanelWidth('bpm.test.width', opts));
    expect(result.current[0]).toBe(400);
  });

  it('usePanelWidth clamps stored value', () => {
    localStorage.setItem('bpm.test.width', '9999');
    expect(renderHook(() => usePanelWidth('bpm.test.width', opts)).result.current[0]).toBe(640);
    localStorage.setItem('bpm.test.width', 'abc');
    expect(renderHook(() => usePanelWidth('bpm.test.width', opts)).result.current[0]).toBe(400);
  });

  it('persists on change, clamped', () => {
    const { result } = renderHook(() => usePanelWidth('bpm.test.width', opts));
    act(() => result.current[1](500));
    expect(result.current[0]).toBe(500);
    expect(localStorage.getItem('bpm.test.width')).toBe('500');
    act(() => result.current[1](10));
    expect(result.current[0]).toBe(320);
  });

  it('sub-key shares one object', () => {
    const history = renderHook(() =>
      usePanelWidth('bpm.aiMode.widths#history', { defaultValue: 260, min: 200, max: 360 })
    );
    const app = renderHook(() =>
      usePanelWidth('bpm.aiMode.widths#app', { defaultValue: 420, min: 360, max: 640 })
    );
    act(() => history.result.current[1](300));
    act(() => app.result.current[1](500));
    expect(JSON.parse(localStorage.getItem('bpm.aiMode.widths')!)).toEqual({
      history: 300,
      app: 500,
    });
  });

  it('ignores a corrupt shared object', () => {
    localStorage.setItem('bpm.aiMode.widths', '{bad');
    const { result } = renderHook(() =>
      usePanelWidth('bpm.aiMode.widths#app', { defaultValue: 420, min: 360, max: 640 })
    );
    expect(result.current[0]).toBe(420);
  });
});
