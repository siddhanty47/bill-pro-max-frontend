/**
 * @file Scroll like a native app inside the shell's scroll container: a new screen opens at the
 * top; going back puts the previous screen where the user left it, once its content is tall
 * enough (data may still be arriving). Only a change of page counts: `?panel=`, tabs and filters
 * in the query keep the position.
 */
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const positions = new Map<string, number>();
/** Frames to keep trying while the restored page grows (about 1 s) */
const MAX_FRAMES = 60;

export function useScrollRestoration(ref: RefObject<HTMLElement | null>) {
  const location = useLocation();
  const type = useNavigationType();
  const lastPath = useRef(location.pathname);

  // Remember where this entry is scrolled to
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const key = location.key;
    const onScroll = () => positions.set(key, el.scrollTop);
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [ref, location.key]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || lastPath.current === location.pathname) return;
    lastPath.current = location.pathname;
    if (type !== 'POP') {
      el.scrollTop = 0;
      return;
    }
    const target = positions.get(location.key) ?? 0;
    let frame = 0;
    let id = 0;
    const stop = () => cancelAnimationFrame(id);
    const attempt = () => {
      el.scrollTop = target;
      if (Math.abs(el.scrollTop - target) > 1 && frame++ < MAX_FRAMES) {
        id = requestAnimationFrame(attempt);
      }
    };
    attempt();
    // The user taking over ends the restore
    el.addEventListener('touchstart', stop, { passive: true, once: true });
    el.addEventListener('wheel', stop, { passive: true, once: true });
    return () => {
      stop();
      el.removeEventListener('touchstart', stop);
      el.removeEventListener('wheel', stop);
    };
  }, [ref, location.key, location.pathname, type]);
}
