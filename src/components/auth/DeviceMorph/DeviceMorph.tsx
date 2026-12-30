import { useEffect, useRef } from 'react';
import { frame } from './timeline';
import { DesktopScreen, PhoneScreen } from './Screens';
import styles from './DeviceMorph.module.css';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

interface DeviceMorphProps {
  /** Length of the animation in ms */
  duration?: number;
}

/**
 * A phone rises with Bill Pro Max on screen, turns to landscape and becomes a desktop monitor
 * showing the desktop app, then holds: the same product on any device. Plays once, filling its
 * parent. Decorative (aria-hidden). Same timeline as the billpromax.com home page, which plays it on
 * scroll instead.
 */
export function DeviceMorph({ duration = 4200 }: DeviceMorphProps) {
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const reduced = window.matchMedia?.(REDUCED_MOTION).matches ?? false;

    let progress = reduced ? 1 : 0;
    const apply = () => {
      const f = frame(progress, stage.clientWidth, stage.clientHeight);
      for (const [k, v] of Object.entries(f)) stage.style.setProperty(k, v);
    };
    apply();
    stage.dataset.ready = 'true';

    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(apply);
    ro?.observe(stage);
    if (reduced) return () => ro?.disconnect();

    let raf = 0;
    const start = performance.now() + 250;
    const tick = (now: number) => {
      progress = Math.min(1, Math.max(0, (now - start) / duration));
      apply();
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, [duration]);

  return (
    <div ref={stageRef} className={styles.stage} aria-hidden="true" data-testid="device-morph">
      <div className={styles.glow} />
      <div className={styles.rig}>
        <div className={styles.neck} />
        <div className={styles.base} />
        <div className={styles.device}>
          <div className={styles.screen} data-theme="light">
            <div className={styles.island} />
            <div className={styles.mobile}>
              <PhoneScreen />
            </div>
            <div className={styles.desktop}>
              <DesktopScreen />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
