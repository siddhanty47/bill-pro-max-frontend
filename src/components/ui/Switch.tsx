import { Icon, type IconName } from './Icon';
import styles from './Switch.module.css';

export type SwitchTone = 'accent' | 'ai';

export interface SwitchProps {
  /** Accessible name; also the hover tooltip (the switch has no visible text). */
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Glyph drawn in the thumb. */
  icon?: IconName;
  /** `ai`: gradient-bordered track and gradient thumb when on (AI features only). */
  tone?: SwitchTone;
  className?: string;
}

/** An on/off switch (`role="switch"`). Space/Enter toggle it, like any button. */
export function Switch({
  label,
  checked,
  onChange,
  icon,
  tone = 'accent',
  className,
}: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      className={[styles.switch, styles[tone], className ?? ''].filter(Boolean).join(' ')}
      onClick={() => onChange(!checked)}
    >
      <span className={styles.thumb} aria-hidden="true">
        {icon && <Icon name={icon} size={14} />}
      </span>
    </button>
  );
}
