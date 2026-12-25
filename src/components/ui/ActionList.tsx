import type { ActionItem } from './ActionMenu';
import { Icon } from './Icon';
import styles from './ActionList.module.css';

export type ActionListProps = {
  /** Heading above the card, e.g. "Reports" */
  title: string;
  items: ActionItem[];
};

/**
 * Actions written out as rows (icon, words, chevron) under a heading: a list page's tools and
 * reports on phones, where a ⋯ menu would hide them. Destructive ones come last.
 */
export function ActionList({ title, items }: ActionListProps) {
  if (items.length === 0) return null;
  const ordered = [
    ...items.filter(i => i.tone !== 'danger'),
    ...items.filter(i => i.tone === 'danger'),
  ];
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>{title}</h2>
      <ul className={styles.card}>
        {ordered.map(item => (
          <li key={item.id}>
            <button
              type="button"
              className={[styles.row, item.tone === 'danger' ? styles.danger : '']
                .filter(Boolean)
                .join(' ')}
              aria-disabled={item.disabled || undefined}
              onClick={() => {
                if (!item.disabled) item.onSelect();
              }}
            >
              {item.icon && (
                <span className={styles.icon}>
                  <Icon name={item.icon} size={18} />
                </span>
              )}
              <span className={styles.text}>
                {item.label}
                {item.disabled && item.disabledReason && (
                  <span className={styles.reason}>{item.disabledReason}</span>
                )}
              </span>
              <span className={styles.chevron}>
                <Icon name="chevron-right" size={16} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
