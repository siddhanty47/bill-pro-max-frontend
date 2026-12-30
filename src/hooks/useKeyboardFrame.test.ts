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
    this.dispatchEvent(new Event(event));
  }
}

let vv: FakeViewport;
let root: HTMLElement;
let field: HTMLTextAreaElement;
let scrollTo: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'],
  });
  vv = new FakeViewport();
  scrollTo = vi.fn();
  vi.stubGlobal('visualViewport', vv);
  vi.stubGlobal('scrollTo', scrollTo);
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800);
  root = document.createElement('section');
  field = document.createElement('textarea');
  root.append(field);
  document.body.append(root);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

const start = (active = true) =>
  renderHook(({ on }) => useKeyboardFrame(on, { current: root }), {
    initialProps: { on: active },
  });
const settle = () => act(() => vi.advanceTimersByTime(1500));
const cssVar = (name: string) => document.body.style.getPropertyValue(name);
const state = () => document.body.getAttribute('data-keyboard');

function touch(type: string, target: Element, y = 10) {
  const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
    touches: type === 'touchend' ? [] : [{ clientX: 10, clientY: y }],
    changedTouches: [{ clientX: 10, clientY: y }],
  });
  target.dispatchEvent(event);
  return event;
}
function tap(target: Element) {
  touch('touchstart', target);
  return touch('touchend', target);
}

/** An element jsdom reports as having more content than fits. */
function scroller() {
  const el = document.createElement('div');
  el.style.overflowY = 'auto';
  Object.defineProperty(el, 'scrollHeight', { value: 500 });
  Object.defineProperty(el, 'clientHeight', { value: 100 });
  const child = document.createElement('p');
  el.append(child);
  root.append(el);
  return child;
}

describe('useKeyboardFrame', () => {
  it('publishes the height left above the keyboard while it is open', () => {
    start();
    expect(state()).toBeNull();
    vv.set({ height: 450 });
    expect(state()).toBe('');
    expect(cssVar('--visible-height')).toBe('450px');
    vv.set({ height: 800 });
    expect(state()).toBeNull();
    expect(cssVar('--visible-height')).toBe('');
  });

  it('focuses a tapped field itself, lifted away so iOS does not slide the page to it', () => {
    start();
    const lifted: string[] = [];
    field.addEventListener('focus', () => lifted.push(field.style.transform));
    field.value = 'half a question';
    expect(tap(field).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(field);
    expect(lifted[0]).toContain('translateY(-');
    expect(field.selectionStart).toBe(field.value.length);
    act(() => vi.advanceTimersByTime(20));
    expect(field.style.transform).toBe('');
    // Already typing: a tap places the cursor as usual.
    expect(tap(field).defaultPrevented).toBe(false);
  });

  it('leaves scrolling over a field, long presses and other controls alone', () => {
    start();
    touch('touchstart', field, 10);
    expect(touch('touchend', field, 60).defaultPrevented).toBe(false);
    const button = document.createElement('button');
    const file = Object.assign(document.createElement('input'), { type: 'file' });
    const locked = Object.assign(document.createElement('input'), { disabled: true });
    root.append(button, file, locked);
    for (const el of [button, file, locked]) expect(tap(el).defaultPrevented).toBe(false);
    const now = vi.spyOn(performance, 'now').mockReturnValue(0);
    touch('touchstart', field);
    now.mockReturnValue(900);
    expect(touch('touchend', field).defaultPrevented).toBe(false);
  });

  describe('a tap on a button while typing', () => {
    function typingWith(tag: 'button' | 'a' = 'button') {
      start();
      const control = document.createElement(tag);
      if (control instanceof HTMLAnchorElement) control.href = '#there';
      const icon = document.createElement('span');
      control.append(icon);
      const clicked = vi.fn();
      control.addEventListener('click', clicked);
      root.append(control);
      field.focus();
      vv.set({ height: 450 });
      return { control, icon, clicked };
    }

    it.each(['button', 'a'] as const)(
      'presses the %s at once and once, before the keyboard can move it',
      tag => {
        const { icon, clicked } = typingWith(tag);
        clicked.mockImplementation(() => expect(state()).toBe(''));
        expect(tap(icon).defaultPrevented).toBe(true); // so the browser sends no second click
        expect(clicked).toHaveBeenCalledTimes(1);
        expect(document.activeElement).toBe(field);
      }
    );

    it('sends the form the button belongs to', () => {
      const { control } = typingWith();
      const form = document.createElement('form');
      const submitted = vi.fn((e: Event) => e.preventDefault());
      form.addEventListener('submit', submitted);
      root.append(form);
      form.append(control);
      tap(control);
      expect(submitted).toHaveBeenCalledTimes(1);
    });

    it('leaves disabled buttons, drags and a touch that stops a moving list alone', () => {
      const { control, clicked } = typingWith();
      touch('touchstart', control, 10);
      expect(touch('touchend', control, 60).defaultPrevented).toBe(false);
      field.dispatchEvent(new Event('scroll'));
      expect(tap(control).defaultPrevented).toBe(false);
      (control as HTMLButtonElement).disabled = true;
      vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000);
      expect(tap(control).defaultPrevented).toBe(false);
      expect(clicked).not.toHaveBeenCalled();
    });
  });

  it('moves up together with the keyboard once its height is known', () => {
    start();
    vv.set({ height: 450 });
    settle();
    field.focus();
    field.blur();
    vv.set({ height: 800 });

    tap(field);
    expect(cssVar('--visible-height')).toBe('450px');
    // Sizes reported halfway through the animation don't pull it back down.
    vv.set({ height: 640 });
    expect(cssVar('--visible-height')).toBe('450px');
    vv.set({ height: 450 });
    settle();
    expect(cssVar('--visible-height')).toBe('450px');
  });

  it('goes back to full height when no keyboard comes (a hardware keyboard)', () => {
    localStorage.setItem('bpm.keyboardHeight', '350');
    start();
    tap(field);
    expect(state()).toBe('');
    settle();
    expect(state()).toBeNull();
  });

  it('settles on the real height when the keyboard is smaller than last time', () => {
    localStorage.setItem('bpm.keyboardHeight', '350');
    start();
    tap(field);
    vv.set({ height: 520 });
    settle();
    expect(cssVar('--visible-height')).toBe('520px');
  });

  it('goes down with the keyboard as soon as the field is left, not after', () => {
    start();
    field.focus();
    vv.set({ height: 450 });
    field.blur();
    expect(state()).toBeNull();
    vv.set({ height: 600 }); // still closing
    expect(state()).toBeNull();
    vv.set({ height: 800 });
    settle();
    expect(state()).toBeNull();
  });

  it('stays up when the focus moves to another field', () => {
    start();
    const other = document.createElement('input');
    root.append(other);
    field.focus();
    vv.set({ height: 450 });
    other.focus();
    expect(state()).toBe('');
  });

  it('never moves during a page slide: undoes it once, and follows only if it stays', () => {
    start();
    vv.set({ height: 450 });
    vv.set({ offsetTop: 180 }, 'scroll');
    vv.set({ offsetTop: 100 }, 'scroll');
    expect(state()).toBe('');
    expect(cssVar('--visible-top')).toBe('');
    settle();
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    expect(state()).toBe('panned');
    expect(cssVar('--visible-top')).toBe('100px');

    vv.set({ offsetTop: 0 }, 'scroll');
    settle();
    expect(state()).toBe('');
    expect(cssVar('--visible-top')).toBe('');
  });

  it('does not take browser bars or a pinch zoom for a keyboard', () => {
    start();
    vv.set({ height: 720 });
    expect(state()).toBeNull();
    vv.set({ height: 400, scale: 2 });
    expect(state()).toBeNull();
  });

  it('stops the page from being dragged behind the keyboard, but lets lists scroll', () => {
    start();
    const inList = scroller();
    expect(touch('touchmove', root).defaultPrevented).toBe(false);
    vv.set({ height: 450 });
    expect(touch('touchmove', root).defaultPrevented).toBe(true);
    expect(touch('touchmove', inList).defaultPrevented).toBe(false);
  });

  it('cleans up when it is turned off with the keyboard open', () => {
    const { rerender } = start();
    vv.set({ height: 450 });
    rerender({ on: false });
    expect(state()).toBeNull();
    vv.set({ height: 440 });
    settle();
    expect(state()).toBeNull();
  });

  it('does nothing in a browser without visualViewport', () => {
    vi.stubGlobal('visualViewport', undefined);
    start();
    expect(tap(field).defaultPrevented).toBe(false);
    expect(state()).toBeNull();
  });
});
