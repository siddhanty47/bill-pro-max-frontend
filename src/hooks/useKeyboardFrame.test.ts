import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useKeyboardFrame } from './useKeyboardFrame';

/** A stand-in for `window.visualViewport` whose size a test can change. */
class FakeViewport extends EventTarget {
  height = 800;
  offsetTop = 0;
  scale = 1;
  set(next: Partial<Pick<FakeViewport, 'height' | 'offsetTop' | 'scale'>>, event = 'resize') {
    Object.assign(this, next);
    act(() => void this.dispatchEvent(new Event(event)));
  }
}

let vv: FakeViewport;

beforeEach(() => {
  vv = new FakeViewport();
  vi.stubGlobal('visualViewport', vv);
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

const cssVar = (name: string) => document.body.style.getPropertyValue(name);

function touchMove(target: Element) {
  const event = new Event('touchmove', { bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

/** An element jsdom reports as having more content than fits. */
function scroller() {
  const el = document.createElement('div');
  el.style.overflowY = 'auto';
  Object.defineProperty(el, 'scrollHeight', { value: 500 });
  Object.defineProperty(el, 'clientHeight', { value: 100 });
  const child = document.createElement('p');
  el.append(child);
  document.body.append(el);
  return child;
}

describe('useKeyboardFrame', () => {
  it('publishes the visible area while the keyboard is open, following the page slide', () => {
    renderHook(() => useKeyboardFrame(true));
    expect(document.body).not.toHaveAttribute('data-keyboard');

    vv.set({ height: 450, offsetTop: 300 });
    expect(document.body).toHaveAttribute('data-keyboard');
    expect(cssVar('--visible-top')).toBe('300px');
    expect(cssVar('--visible-height')).toBe('450px');

    vv.set({ offsetTop: 120 }, 'scroll');
    expect(cssVar('--visible-top')).toBe('120px');

    vv.set({ height: 800, offsetTop: 0 });
    expect(document.body).not.toHaveAttribute('data-keyboard');
    expect(cssVar('--visible-height')).toBe('');
  });

  it('does not take browser bars or a pinch zoom for a keyboard', () => {
    renderHook(() => useKeyboardFrame(true));
    vv.set({ height: 720 });
    expect(document.body).not.toHaveAttribute('data-keyboard');
    vv.set({ height: 400, scale: 2 });
    expect(document.body).not.toHaveAttribute('data-keyboard');
  });

  it('stops the page from being dragged behind the keyboard, but lets lists scroll', () => {
    renderHook(() => useKeyboardFrame(true));
    const fixed = document.createElement('div');
    document.body.append(fixed);
    const inList = scroller();

    expect(touchMove(fixed).defaultPrevented).toBe(false);
    vv.set({ height: 450 });
    expect(touchMove(fixed).defaultPrevented).toBe(true);
    expect(touchMove(inList).defaultPrevented).toBe(false);
  });

  it('cleans up when it is turned off with the keyboard open', () => {
    const { rerender } = renderHook(({ on }) => useKeyboardFrame(on), {
      initialProps: { on: true },
    });
    vv.set({ height: 450 });
    rerender({ on: false });
    expect(document.body).not.toHaveAttribute('data-keyboard');
    vv.set({ height: 440 });
    expect(document.body).not.toHaveAttribute('data-keyboard');
  });

  it('does nothing in a browser without visualViewport', () => {
    vi.stubGlobal('visualViewport', undefined);
    renderHook(() => useKeyboardFrame(true));
    expect(document.body).not.toHaveAttribute('data-keyboard');
  });
});
