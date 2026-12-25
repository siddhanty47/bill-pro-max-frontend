/**
 * @file Swipe from the left edge to go back, for the iPhone home-screen app: iOS gives Safari
 * this gesture but not an installed web app. A round arrow follows the finger and fills in once
 * the swipe will go back. Android has its own system back, and Safari its own swipe, so this
 * renders nothing there.
 */
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Icon } from '../components/ui';
import { useBack } from './navHistory';
import { needsEdgeSwipe, parentPath, TRIGGER_PX, EDGE_PX } from './edgeSwipe';
import styles from './EdgeSwipeBack.module.css';

export function EdgeSwipeBack({ enabled = needsEdgeSwipe() }: { enabled?: boolean }) {
  const { pathname } = useLocation();
  const { back, canGoBack } = useBack(parentPath(pathname));
  const can = canGoBack || pathname !== '/';
  const hint = useRef<HTMLDivElement>(null);
  const backRef = useRef(back);
  useEffect(() => {
    backRef.current = back;
  }, [back]);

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
      <Icon name="chevron-left" size={20} />
    </div>
  );
}
