import { CoinMark } from './CoinLoader';
import { Icon } from './Icon';
import styles from './Brand.module.css';

export type BrandProps = {
  /** `md` (default) matches the app header; `sm` suits tight bars. */
  size?: 'sm' | 'md';
  /** At ≤480 show the mark only; the wordmark stays readable to assistive tech. */
  collapseName?: boolean;
  /** The logo is a button: it rolls once each time this goes up. */
  rolls?: number;
  /** Placement only. */
  className?: string;
};

/** The Bill Pro Max mark with its wordmark. Decorative-free: the wordmark is real text. */
export function Brand({ size = 'md', collapseName, rolls = 0, className }: BrandProps) {
  const px = size === 'sm' ? 16 : 20;
  return (
    <span className={[styles.brand, styles[size], className ?? ''].filter(Boolean).join(' ')}>
      {rolls > 0 ? (
        <CoinMark rolls={rolls} size={px} className={styles.rollingMark} />
      ) : (
        <Icon name="brand" size={px} className={styles.mark} />
      )}
      <span className={collapseName ? styles.collapsible : undefined}>Bill Pro Max</span>
    </span>
  );
}
