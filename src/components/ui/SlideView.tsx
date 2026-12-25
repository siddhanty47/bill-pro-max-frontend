/**
 * @fileoverview Keyed slide between views (weeks, months, tab panels)
 * @description When `viewKey` changes the old view slides out and the new one
 * slides in, in the direction of travel. The old view is the same React
 * instance (kept by key), so its state survives the slide; it is dropped when
 * the incoming slide ends, or after a fallback timeout. Under reduced motion
 * the change is instant.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import styles from './SlideView.module.css';

export type SlideDirection = 'next' | 'prev';

export interface SlideViewProps {
  viewKey: string;
  direction: SlideDirection;
  children: ReactNode;
  /** Placement only. */
  className?: string;
  /** Receives the track element: pass it to `setSlideDrag` (from useSwipe) while a finger drags. */
  dragRef?: (el: HTMLDivElement | null) => void;
}

/** Slide duration plus slack: drops the outgoing view if `animationend` never fires. */
const FALLBACK_MS = 320;

interface Outgoing {
  key: string;
  node: ReactNode;
  direction: SlideDirection;
}

interface ViewState {
  key: string;
  node: ReactNode;
  out: Outgoing | null;
}

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

export function SlideView({ viewKey, direction, children, className, dragRef }: SlideViewProps) {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [view, setView] = useState<ViewState>({ key: viewKey, node: children, out: null });

  // Remember the latest children, and on a key change keep the old ones as the outgoing view.
  if (view.key !== viewKey) {
    setView({
      key: viewKey,
      node: children,
      out: reduced ? null : { key: view.key, node: view.node, direction },
    });
  } else if (view.node !== children) {
    setView({ ...view, node: children });
  }

  const out = view.key === viewKey ? view.out : null;
  const outKey = out?.key;
  const [track, setTrack] = useState<HTMLDivElement | null>(null);
  // A released drag (useSwipe releaseSlideDrag) only shapes the slide that follows it.
  useEffect(() => {
    if (outKey || !track) return;
    track.removeAttribute('data-release');
    track.style.removeProperty('--release-x');
  }, [outKey, track, viewKey]);
  useEffect(() => {
    if (!outKey) return;
    const timer = setTimeout(() => setView(v => ({ ...v, out: null })), FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [outKey]);

  // A native listener: React maps onAnimationEnd to a vendor-prefixed name in some engines.
  // Only the incoming pane's own slide (the track's last child) ends the transition.
  useEffect(() => {
    if (!track) return;
    const onEnd = (e: Event) => {
      if (e.target === track.lastElementChild) setView(v => ({ ...v, out: null }));
    };
    track.addEventListener('animationend', onEnd);
    return () => track.removeEventListener('animationend', onEnd);
  }, [track]);
  const trackRef = useCallback(
    (el: HTMLDivElement | null) => {
      setTrack(el);
      dragRef?.(el);
    },
    [dragRef]
  );

  return (
    <div className={cx(styles.view, className)}>
      <div ref={trackRef} className={styles.track}>
        {out && (
          <div
            key={`v-${out.key}`}
            className={cx(styles.pane, styles.out, styles[out.direction])}
            aria-hidden="true"
            inert
          >
            {out.node}
          </div>
        )}
        <div
          key={`v-${viewKey}`}
          className={cx(styles.pane, out && styles.in, out && styles[out.direction])}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
