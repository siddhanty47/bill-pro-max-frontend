/**
 * @fileoverview Room left above the on-screen keyboard
 * @description iOS (and Chrome since 108) does not resize the page when the keyboard opens: it
 * covers the bottom, and iOS also slides the whole page up to show the field. While `active`, this
 * makes a full-screen panel (`root`) behave like a native chat instead, where the top bar never
 * moves and the content shrinks from below:
 *
 * - It focuses a tapped field itself with the field lifted off screen for a frame, so iOS finds
 *   nothing to slide to (the approach react-aria and vaul use).
 * - It publishes the height left above the keyboard on `<body>` (`data-keyboard`,
 *   `--visible-height`); the panel's CSS uses it and animates the change. The keyboard's last height
 *   is remembered, so the panel moves with the keyboard, not after it.
 * - It never follows a slide while it happens. One that is still there once things settle is undone;
 *   if that fails, `data-keyboard="panned"` + `--visible-top` put the panel where the user looks.
 * - The page can't be dragged behind the keyboard; lists still scroll.
 * - A tapped button or link acts at once. Left to iOS, the tap first closes the keyboard, the panel
 *   grows, the button moves from under the finger and the tap is lost (Send needed two taps).
 */
import { useEffect, type RefObject } from 'react';

/** A smaller difference is a browser bar, not a keyboard. */
const MIN_KEYBOARD_PX = 120;
/** No viewport change for this long: the keyboard has stopped moving. */
const SETTLED_MS = 300;
/** How long to wait for a keyboard that was expected to open or close. */
const EXPECTED_MS = 1000;
/** A touch that moved further, or lasted longer, is not a tap. */
const TAP_PX = 10;
const TAP_MS = 500;
/** A touch this soon after a list moved stops the list; it is not a tap on what is under it. */
const SCROLLING_MS = 150;
const HEIGHT_KEY = 'bpm.keyboardHeight';

const TEXT_INPUTS = ['text', 'search', 'tel', 'url', 'email', 'password', 'number'];

type TextField = HTMLInputElement | HTMLTextAreaElement;

function isTextField(el: EventTarget | null): el is TextField {
  if (el instanceof HTMLTextAreaElement) return !el.disabled;
  return el instanceof HTMLInputElement && !el.disabled && TEXT_INPUTS.includes(el.type);
}

/** The button or link a tap landed on, if it can be used. */
function tappedControl(target: EventTarget | null): HTMLElement | null {
  const el = target instanceof Element ? target.closest<HTMLElement>('button, a[href]') : null;
  return el?.matches(':disabled') ? null : el;
}

/** Whether `target` is inside something that can scroll (and isn't just the page). */
function inScroller(target: EventTarget | null): boolean {
  for (let el = target instanceof Element ? target : null; el; el = el.parentElement) {
    if (el === document.body) return false;
    const { overflowX, overflowY } = getComputedStyle(el);
    if (/auto|scroll/.test(overflowY) && el.scrollHeight > el.clientHeight) return true;
    if (/auto|scroll/.test(overflowX) && el.scrollWidth > el.clientWidth) return true;
  }
  return false;
}

const holdPage = (e: TouchEvent) => {
  if (e.cancelable && !inScroller(e.target)) e.preventDefault();
};

/** For one frame iOS sees the field at the top, so it doesn't slide the page to it. */
function lift(field: TextField) {
  field.style.transform = 'translateY(-2000px)';
  requestAnimationFrame(() => {
    field.style.transform = '';
  });
}

// Not window.innerHeight: on iOS that shrinks with the keyboard too.
const pageHeight = () => document.documentElement.clientHeight;

/** The keyboard's height last time, if it makes sense on this screen; else 0. */
function lastKeyboardHeight(): number {
  try {
    const px = Number(localStorage.getItem(HEIGHT_KEY));
    return px >= MIN_KEYBOARD_PX && px < pageHeight() * 0.7 ? px : 0;
  } catch {
    return 0;
  }
}

function rememberKeyboardHeight(px: number) {
  try {
    localStorage.setItem(HEIGHT_KEY, String(Math.round(px)));
  } catch {
    /* storage blocked: the panel just moves a moment after the keyboard */
  }
}

function publish(height: number) {
  document.body.style.setProperty('--visible-height', `${height}px`);
  if (!document.body.hasAttribute('data-keyboard')) document.body.setAttribute('data-keyboard', '');
  document.addEventListener('touchmove', holdPage, { passive: false });
}

function setPanned(top: number) {
  document.body.setAttribute('data-keyboard', top ? 'panned' : '');
  if (top) document.body.style.setProperty('--visible-top', `${top}px`);
  else document.body.style.removeProperty('--visible-top');
}

function clear() {
  document.body.removeAttribute('data-keyboard');
  document.body.style.removeProperty('--visible-top');
  document.body.style.removeProperty('--visible-height');
  document.removeEventListener('touchmove', holdPage);
}

export function useKeyboardFrame(active: boolean, root: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const viewport = window.visualViewport;
    const panel = root.current;
    if (!active || !viewport || !panel) return;

    /** Keyboard height we already made room for, until the real one is known; else 0. */
    let expected = 0;
    /** The field was left: the keyboard is on its way down. */
    let closing = false;
    let slideUndone = false;
    let timer = 0;
    let touch: { x: number; y: number; at: number } | null = null;
    let scrolledAt = -Infinity;

    const keyboardHeight = () => pageHeight() - viewport.height * viewport.scale;

    const settleIn = (ms: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(settled, ms);
    };

    function settled() {
      expected = 0;
      closing = false;
      const height = keyboardHeight();
      if (height < MIN_KEYBOARD_PX) {
        clear();
        return;
      }
      rememberKeyboardHeight(height);
      publish(viewport!.height);
      if (viewport!.offsetTop <= 1) {
        slideUndone = false;
        setPanned(0);
      } else if (!slideUndone) {
        slideUndone = true;
        window.scrollTo(0, 0);
        settleIn(SETTLED_MS);
      } else {
        setPanned(viewport!.offsetTop);
      }
    }

    const update = () => {
      const height = keyboardHeight();
      if (height >= MIN_KEYBOARD_PX) {
        if (!closing && height >= expected) publish(viewport.height);
      } else if (!expected) {
        closing = false;
        slideUndone = false;
        clear();
      }
      settleIn(expected || closing ? EXPECTED_MS : SETTLED_MS);
    };

    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      const at = performance.now();
      const single = e.touches.length === 1 && at - scrolledAt > SCROLLING_MS;
      touch = single ? { x: t.clientX, y: t.clientY, at } : null;
    };

    const onScroll = () => {
      scrolledAt = performance.now();
    };

    const onTouchEnd = (e: TouchEvent) => {
      const from = touch;
      touch = null;
      const field = e.target;
      if (!from || field === document.activeElement) return;
      const typing =
        document.body.hasAttribute('data-keyboard') && isTextField(document.activeElement);
      const control = typing ? tappedControl(field) : null;
      if (!control && !isTextField(field)) return;
      const { clientX, clientY } = e.changedTouches[0];
      const moved = Math.max(Math.abs(clientX - from.x), Math.abs(clientY - from.y));
      if (moved > TAP_PX || performance.now() - from.at > TAP_MS) return;

      if (control) {
        if (!e.cancelable) return;
        e.preventDefault(); // no second click from the browser, and the keyboard stays
        control.click();
        return;
      }
      if (!isTextField(field)) return;
      e.preventDefault(); // we focus it, so it can be lifted first
      if (keyboardHeight() < MIN_KEYBOARD_PX) {
        expected = lastKeyboardHeight();
        if (expected) publish(pageHeight() - expected);
        settleIn(EXPECTED_MS);
      }
      lift(field);
      field.focus({ preventScroll: true });
      if (field instanceof HTMLTextAreaElement) {
        field.setSelectionRange(field.value.length, field.value.length);
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      if (!isTextField(e.target)) return;
      closing = false;
      lift(e.target); // also for the keyboard's own next/previous arrows
    };

    const onFocusOut = (e: FocusEvent) => {
      if (!isTextField(e.target) || isTextField(e.relatedTarget)) return;
      if (!document.body.hasAttribute('data-keyboard')) return;
      closing = true;
      expected = 0;
      clear();
      settleIn(EXPECTED_MS);
    };

    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    panel.addEventListener('touchstart', onTouchStart, { passive: true });
    panel.addEventListener('touchend', onTouchEnd, { passive: false });
    panel.addEventListener('scroll', onScroll, { passive: true, capture: true });
    panel.addEventListener('focusin', onFocusIn);
    panel.addEventListener('focusout', onFocusOut);
    return () => {
      window.clearTimeout(timer);
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      panel.removeEventListener('touchstart', onTouchStart);
      panel.removeEventListener('touchend', onTouchEnd);
      panel.removeEventListener('scroll', onScroll, { capture: true });
      panel.removeEventListener('focusin', onFocusIn);
      panel.removeEventListener('focusout', onFocusOut);
      clear();
    };
  }, [active, root]);
}
