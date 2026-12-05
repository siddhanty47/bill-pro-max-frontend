import { Link } from 'react-router-dom';
import { Icon } from './Icon';
import styles from './BackLink.module.css';

export type BackLinkProps = {
  /** Where "back" goes, e.g. "/parties" */
  to: string;
  /** What it goes back to, e.g. "Parties"; the accessible name is "Back to {label}" */
  label: string;
  /** Placement only */
  className?: string;
};

/** The small "← Parties" link above a detail page's title */
export function BackLink({ to, label, className }: BackLinkProps) {
  return (
    <Link
      to={to}
      className={[styles.back, className ?? ''].filter(Boolean).join(' ')}
      aria-label={`Back to ${label}`}
    >
      <Icon name="arrow-left" size={14} />
      {label}
    </Link>
  );
}
