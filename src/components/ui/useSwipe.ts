/**
 * @fileoverview Horizontal swipe gesture for paged content
 * @description Spread the returned handlers on the swipe root. Touch and pen only
 * (a mouse drag selects text instead). The gesture starts once the finger has
 * moved 10px and more sideways than up/down, and commits at `threshold`px:
 * left calls `onNext`, right calls `onPrev`. It never starts inside a form
 * control, a `[data-no-swipe]` element or anything that scrolls sideways, so
 * tables and nested swipers keep their own gestures. Give the root
 * `touch-action: pan-y pinch-zoom` so the browser leaves sideways moves to us.
 */
import { useRef, type PointerEvent } from 'react';

export interface SwipeOptions {
  onPrev?: () => void;
  onNext?: () => void;
  /** Distance (px) that commits the swipe. Default 50. */
  threshold?: number;
  /** Called with the sideways offset while dragging, and 0 when it ends. */
  onDrag?: (dx: number) => void;
}

export interface SwipeHandlers {
  onPointerDown: (e: PointerEvent<HTMLElement>) => void;
  onPointerMove: (e: PointerEvent<HTMLElement>) => void;
  onPointerUp: (e: PointerEvent<HTMLElement>) => void;
  onPointerCancel: (e: PointerEvent<HTMLElement>) => void;
}

const SLOP = 10;
const FORM_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

function scrollsSideways(el: HTMLElement): boolean {
  if (el.scrollWidth <= el.clientWidth) return false;
  const overflow = getComputedStyle(el).overflowX;
  return overflow === 'auto' || overflow === 'scroll';
}

/**
 * True when the press starts somewhere that owns its own sideways gesture, or
 * outside the page content: a portalled sheet or popover (React bubbles its
 * events through the portal) or a dialog rendered inside the swipe root.
 */
function ignored(target: EventTarget | null, root: HTMLElement): boolean {
  if (!(target instanceof Node) || !root.contains(target)) return true;
  let el = target instanceof HTMLElement ? target : target.parentElement;
  while (el && el !== root) {
    if (
      FORM_TAGS.has(el.tagName) ||
      el.hasAttribute('data-no-swipe') ||
      el.getAttribute('role') === 'dialog' ||
      scrollsSideways(el)
    ) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

interface Gesture {
  x: number;
  y: number;
  id: number;
  decided: boolean;
  horizontal: boolean;
}

export function useSwipe(opts: SwipeOptions): SwipeHandlers {
  const gesture = useRef<Gesture | null>(null);

  const end = (e: PointerEvent<HTMLElement>, commit: boolean) => {
    const g = gesture.current;
    if (!g || e.pointerId !== g.id) return;
    gesture.current = null;
    if (!g.horizontal) return;
    if (commit) {
      const dx = e.clientX - g.x;
      const threshold = opts.threshold ?? 50;
      if (dx <= -threshold) opts.onNext?.();
      else if (dx >= threshold) opts.onPrev?.();
    }
    opts.onDrag?.(0);
  };

  return {
    onPointerDown: e => {
      if (e.pointerType === 'mouse' || ignored(e.target, e.currentTarget)) return;
      gesture.current = {
        x: e.clientX,
        y: e.clientY,
        id: e.pointerId,
        decided: false,
        horizontal: false,
      };
    },
    onPointerMove: e => {
      const g = gesture.current;
      if (!g || e.pointerId !== g.id) return;
      const dx = e.clientX - g.x;
      const dy = e.clientY - g.y;
      if (!g.decided) {
        if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
        g.decided = true;
        g.horizontal = Math.abs(dx) > Math.abs(dy);
        if (!g.horizontal) {
          gesture.current = null;
          return;
        }
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }
      opts.onDrag?.(dx);
    },
    onPointerUp: e => end(e, true),
    onPointerCancel: e => end(e, false),
  };
}

/** Follow the finger on a `SlideView` track (its `dragRef`): offsets the track by `dx`px; 0 puts it back. */
export function setSlideDrag(track: HTMLElement | null, dx: number) {
  if (!track) return;
  if (dx === 0) {
    track.removeAttribute('data-drag');
    track.style.removeProperty('--drag-x');
    return;
  }
  track.setAttribute('data-drag', '');
  track.style.setProperty('--drag-x', `${dx}px`);
}
