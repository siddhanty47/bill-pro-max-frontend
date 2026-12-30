import { useState } from 'react';
import styles from './Avatar.module.css';

export type AvatarProps = {
  initials: string;
  /** Picture URL (photo or logo); the initials show without one, or when it fails to load */
  src?: string;
  size?: 'sm' | 'md' | 'lg';
  /** person: round neutral (account). business: rounded-square accent letter badge. */
  variant?: 'person' | 'business';
  className?: string;
};

/**
 * Picture or initials badge. Non-interactive and aria-hidden: put it inside a Button or
 * IconButton, which carries the accessible name and the tap area.
 */
export function Avatar({ initials, src, size = 'md', variant = 'person', className }: AvatarProps) {
  const [failed, setFailed] = useState<string>();
  const picture = src && src !== failed ? src : undefined;
  return (
    <span
      aria-hidden="true"
      className={[
        styles.avatar,
        styles[size],
        styles[variant],
        picture ? styles.picture : '',
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {picture ? (
        <img
          className={styles.image}
          src={picture}
          alt=""
          draggable={false}
          onError={() => setFailed(picture)}
        />
      ) : (
        initials
      )}
    </span>
  );
}
