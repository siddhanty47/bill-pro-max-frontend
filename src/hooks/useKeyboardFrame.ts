/**
 * @fileoverview Room left above the on-screen keyboard
 * @description iOS (and Chrome since 108) does not resize the page when the keyboard opens: it
 * covers the bottom and slides the page up, so fixed bars end up in odd places. While `active`,
 * this publishes the part still visible on `<body>`: `data-keyboard`, `--visible-top` and
 * `--visible-height` (px). A full-screen chat sizes itself to them in CSS. It also stops the page
 * from being dragged around behind the keyboard; anything that scrolls on its own still does.
 */
import { useEffect } from 'react';

/** A smaller difference is a browser bar, not a keyboard. */
const MIN_KEYBOARD_PX = 120;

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

function clear() {
  document.body.removeAttribute('data-keyboard');
  document.body.style.removeProperty('--visible-top');
  document.body.style.removeProperty('--visible-height');
  document.removeEventListener('touchmove', holdPage);
}

export function useKeyboardFrame(active: boolean): void {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;
    const update = () => {
      // Not window.innerHeight: on iOS that shrinks with the keyboard too.
      const hidden = document.documentElement.clientHeight - viewport.height * viewport.scale;
      if (hidden < MIN_KEYBOARD_PX) {
        clear();
        return;
      }
      document.body.style.setProperty('--visible-top', `${viewport.offsetTop}px`);
      document.body.style.setProperty('--visible-height', `${viewport.height}px`);
      document.body.setAttribute('data-keyboard', '');
      document.addEventListener('touchmove', holdPage, { passive: false });
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      clear();
    };
  }, [active]);
}
