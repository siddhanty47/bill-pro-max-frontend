/**
 * @fileoverview One finger reads a chart
 * @description Recharts follows a finger by itself (its tooltip and cursor), but a phone gives a
 * sideways move to the page: the scroll, or the tab swipe around the chart. This settles who gets
 * it on the first few pixels: sideways belongs to the chart until the finger lifts, up or down
 * scrolls the page and leaves the chart quiet. The last value stays after the finger lifts (the
 * hand no longer covers it) and goes when something else is touched. `--tip-room` is the space
 * above the chart up to the app's header, for the value box (Chart.module.css). The chart's root also needs
 * `data-no-swipe`, so `useSwipe` around it stays out.
 */
import { useEffect, type RefObject } from 'react';

/** Movement (px) before the gesture is judged sideways or not (as in `useSwipe`) */
const SLOP = 6;

export function useChartTouch(root: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let from: { x: number; y: number } | null = null;
    let reading = false;

    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      from = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
      reading = false;
      const page = el.closest('main');
      const pageTop = page
        ? page.getBoundingClientRect().top +
          (parseFloat(getComputedStyle(page).scrollPaddingTop) || 0)
        : 0;
      const room = Math.max(0, Math.round(el.getBoundingClientRect().top - pageTop));
      el.style.setProperty('--tip-room', `${room}px`);
    };
    const onMove = (e: TouchEvent) => {
      if (from && !reading) {
        const dx = Math.abs(e.touches[0].clientX - from.x);
        const dy = Math.abs(e.touches[0].clientY - from.y);
        if (dx >= SLOP || dy >= SLOP) {
          if (dx > dy) reading = true;
          else from = null;
        }
      }
      if (reading) {
        if (e.cancelable) e.preventDefault(); // the page stays still while reading
      } else {
        e.stopPropagation(); // not for the chart: no tooltip while scrolling past
      }
    };
    /** Recharts closes its tooltip when the mouse leaves; a finger never "leaves", so say it did. */
    const onTouchElsewhere = (e: TouchEvent) => {
      if (e.target instanceof Node && el.contains(e.target)) return;
      el.querySelector('.recharts-wrapper')?.dispatchEvent(
        new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body })
      );
    };

    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchstart', onTouchElsewhere, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchstart', onTouchElsewhere);
    };
  }, [root]);
}
