/**
 * @file Swipe from the left edge to go back, for the iPhone home-screen app: iOS gives Safari
 * this gesture but not an installed web app. A round arrow follows the finger and fills in once
 * the swipe will go back. Android has its own system back, and Safari its own swipe, so this
 * renders nothing there.
 */
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { isStandalone } from '../lib/pwaPlatform';
import { Icon } from '../components/ui';
import { useBack } from './navHistory';
import styles from './EdgeSwipeBack.module.css';

/** A touch must start this close to the left edge */
export const EDGE_PX = 24;
/** Horizontal travel that goes back on release */
export const TRIGGER_PX = 72;

/** iPhone or iPad running the installed (home-screen) app */
export function needsEdgeSwipe(ua: string = navigator.userAgent): boolean {
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return ios && isStandalone();
}

/** Parent of a path: "/parties/p1" → "/parties", "/parties" → "/" */
export const parentPath = (pathname: string): string => pathname.replace(/\/[^/]+\/?$/, '') || '/';

export function EdgeSwipeBack({ enabled = needsEdgeSwipe() }: { enabled?: boolean }) {
  const { pathname } = useLocation();
  const { back, canGoBack } = useBack(parentPath(pathname));
  const can = canGoBack || pathname !== '/';
  const hint = useRef<HTMLDivElement>(null);
  const backRef = useRef(back);
  backRef.current = back;

  useEffect(() => {
    if (!enabled || !can) return;
    let start: { x: number; y: number } | null = null;
    let tracking = false;
    const show = (dx: number) => {
      const el = hint.current;
      if (!el) return;
      el.style.setProperty('--pull', `${Math.min(dx, TRIGGER_PX * 1.4)}px`);
      el.dataset.state = dx === 0 ? 'idle' : dx >= TRIGGER_PX ? 'ready' : 'pulling';
    };
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      start =
        t && e.touches.length === 1 && t.clientX <= EDGE_PX ? { x: t.clientX, y: t.clientY } : null;
      tracking = false;
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const t = e.touches[0];
      const dx = t.clientX - start.x;
      const dy = Math.abs(t.clientY - start.y);
      if (!tracking) {
        if (dy > 12 && dy > dx) {
          start = null; // a scroll, not a swipe
          return;
        }
        if (dx > 12) tracking = true;
      }
      if (tracking) {
        if (e.cancelable) e.preventDefault();
        show(Math.max(0, dx));
      }
    };
    const onEnd = (e: TouchEvent) => {
      if (start && tracking) {
        const t = e.changedTouches[0];
        if (t && t.clientX - start.x >= TRIGGER_PX) backRef.current();
      }
      start = null;
      tracking = false;
      show(0);
    };
    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
    };
  }, [enabled, can]);

  if (!enabled || !can) return null;
  return (
    <div ref={hint} className={styles.hint} data-state="idle" aria-hidden="true">
      <Icon name="arrow-left" size={18} />
    </div>
  );
}
