/**
 * @fileoverview Horizontal swipe gesture for paged content
 * @description Spread the returned props on the swipe root (`{...swipe}` passes its `ref`).
 * Touch only (a mouse drag selects text instead). Native, non-passive touch listeners: on the
 * first move past a few pixels the gesture is claimed when it is more sideways than up/down,
 * and from then on the page does not scroll under the finger, so a slightly diagonal swipe
 * still works. A release commits when the finger travelled `threshold`px or flicked fast:
 * left calls `onNext`, right calls `onPrev`. It never starts inside a form control, a
 * `[data-no-swipe]` element, a dialog, anything that scrolls sideways, or at the very left
 * edge (iOS back gesture). Give the root `touch-action: pan-y pinch-zoom`.
 */
import { useCallback, useEffect, useRef } from 'react';

export interface SwipeOptions {
  onPrev?: () => void;
  onNext?: () => void;
  /** Distance (px) that commits the swipe. Default 50. */
  threshold?: number;
  /** Called with the sideways offset while dragging, and 0 when it ends. */
  onDrag?: (dx: number) => void;
}

export interface SwipeHandlers {
  ref: (el: HTMLElement | null) => void;
}

/** Movement (px) before the gesture is judged sideways or not */
const SLOP = 6;
/** A flick this fast (px/ms) commits once the finger moved `FLICK_MIN_PX` */
const FLICK_SPEED = 0.25;
const FLICK_MIN_PX = 20;
/** Speed is measured over the last part of the move (plus the sample just before it) */
const SPEED_WINDOW_MS = 100;
/** Touches starting this close to the left edge belong to the system back gesture */
const EDGE_PX = 20;
const FORM_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

function scrollsSideways(el: HTMLElement): boolean {
  if (el.scrollWidth <= el.clientWidth) return false;
  const overflow = getComputedStyle(el).overflowX;
  return overflow === 'auto' || overflow === 'scroll';
}

/**
 * True when the touch starts somewhere that owns its own sideways gesture, or outside the
 * page content: a dialog rendered inside the swipe root, a form control, a nested swiper.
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
  dx: number;
  /** Recent [time, x] samples for the release speed */
  samples: [number, number][];
}

/**
 * Sideways speed (px/ms) over the last moves; 0 when the finger held still before lifting,
 * so a drag that stops and then lets go is judged by distance only.
 */
function releaseSpeed(samples: [number, number][], now: number): number {
  const [t0, x0] = samples[0];
  const [t1, x1] = samples[samples.length - 1];
  if (now - t1 > SPEED_WINDOW_MS || t1 <= t0) return 0;
  return (x1 - x0) / (t1 - t0);
}

const touchById = (list: TouchList, id: number): Touch | undefined => {
  for (let i = 0; i < list.length; i++) if (list[i].identifier === id) return list[i];
  return undefined;
};

export function useSwipe(opts: SwipeOptions): SwipeHandlers {
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  });
  const cleanup = useRef<(() => void) | null>(null);

  const ref = useCallback((root: HTMLElement | null) => {
    cleanup.current?.();
    cleanup.current = null;
    if (!root) return;
    let g: Gesture | null = null;

    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (e.touches.length !== 1 || !t || t.clientX < EDGE_PX || ignored(e.target, root)) {
        g = null;
        return;
      }
      g = {
        x: t.clientX,
        y: t.clientY,
        id: t.identifier,
        decided: false,
        horizontal: false,
        dx: 0,
        samples: [[performance.now(), t.clientX]],
      };
    };
    const onMove = (e: TouchEvent) => {
      if (!g) return;
      const t = touchById(e.touches, g.id);
      if (!t) return;
      const dx = t.clientX - g.x;
      const dy = t.clientY - g.y;
      if (!g.decided) {
        if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
        g.decided = true;
        g.horizontal = Math.abs(dx) > Math.abs(dy);
        if (!g.horizontal) {
          g = null;
          return;
        }
      }
      if (e.cancelable) e.preventDefault();
      const now = performance.now();
      g.dx = dx;
      g.samples.push([now, t.clientX]);
      while (g.samples.length > 2 && now - g.samples[1][0] > SPEED_WINDOW_MS) g.samples.shift();
      optsRef.current.onDrag?.(dx);
    };
    const finish = (e: TouchEvent, commit: boolean) => {
      if (!g) return;
      const t = touchById(e.changedTouches, g.id);
      if (!t) return;
      const done = g;
      g = null;
      if (!done.horizontal) return;
      const o = optsRef.current;
      if (commit) {
        const dx = t.clientX - done.x;
        const speed = releaseSpeed(done.samples, performance.now());
        const threshold = o.threshold ?? 50;
        const flick = Math.abs(dx) >= FLICK_MIN_PX && Math.abs(speed) >= FLICK_SPEED;
        const forward = dx < 0 && (dx <= -threshold || (flick && speed < 0));
        const backward = dx > 0 && (dx >= threshold || (flick && speed > 0));
        if (forward) o.onNext?.();
        else if (backward) o.onPrev?.();
      }
      o.onDrag?.(0);
    };
    const onEnd = (e: TouchEvent) => finish(e, true);
    const onCancel = (e: TouchEvent) => finish(e, false);

    root.addEventListener('touchstart', onStart, { passive: true });
    root.addEventListener('touchmove', onMove, { passive: false });
    root.addEventListener('touchend', onEnd, { passive: true });
    root.addEventListener('touchcancel', onCancel, { passive: true });
    cleanup.current = () => {
      root.removeEventListener('touchstart', onStart);
      root.removeEventListener('touchmove', onMove);
      root.removeEventListener('touchend', onEnd);
      root.removeEventListener('touchcancel', onCancel);
    };
  }, []);

  return { ref };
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

/**
 * Hand a committed drag over to the `SlideView` slide: the panes start where the finger let go
 * (`--release-x`) instead of jumping back first. `SlideView` clears it when the slide ends.
 */
export function releaseSlideDrag(track: HTMLElement | null, dx: number) {
  if (!track) return;
  track.setAttribute('data-release', '');
  track.style.setProperty('--release-x', `${dx}px`);
  setSlideDrag(track, 0);
}
