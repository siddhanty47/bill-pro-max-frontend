import { useEffect, useRef, useState } from 'react';
import { formatMoney, formatMoneyCompact } from '../../utils/format';
import styles from './FitAmount.module.css';

export type FitAmountProps = {
  /** Rupees */
  value: number;
};

/**
 * An amount that never gets cut off: the full amount (`₹12,34,56,789.50`) while it fits its box,
 * the short form (`₹12.3Cr`) once it would not. The full amount is always in `title` and
 * `aria-label`. A hidden copy of the full amount is measured whenever the box resizes.
 */
export function FitAmount({ value }: FitAmountProps) {
  const box = useRef<HTMLSpanElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const full = formatMoney(value);
  const [short, setShort] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    // Fires once on observe, then on every resize
    const observer = new ResizeObserver(() => {
      setShort((probe.current?.scrollWidth ?? 0) > el.clientWidth);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [full]);

  return (
    <span ref={box} className={styles.fit} title={full} aria-label={full}>
      {short ? formatMoneyCompact(value) : full}
      <span ref={probe} className={styles.probe} aria-hidden="true">
        {full}
      </span>
    </span>
  );
}
