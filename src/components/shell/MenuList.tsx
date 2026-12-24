/**
 * @file Phone Menu body: one rounded card per section, a row per page (tinted icon chip, label,
 * count in words, chevron) or per inline control (the theme switch).
 */
import { useId, type ReactNode } from 'react';
import { Icon, type IconName } from '../ui';
import { menuCount, type MenuTint, type NavCountSpec } from './navConfig';
import styles from './MenuList.module.css';

export type MenuRow =
  | {
      kind: 'link';
      id: string;
      label: string;
      icon: IconName;
      count?: NavCountSpec;
      tone?: 'danger';
      /** Default true; off for actions that don't open a page (Log out) */
      chevron?: boolean;
      onSelect: () => void;
    }
  | { kind: 'control'; id: string; label: string; icon: IconName; control: ReactNode };

export type MenuSection = { id: string; label?: string; tint: MenuTint; rows: MenuRow[] };

export function MenuList({ sections }: { sections: MenuSection[] }) {
  return (
    <div className={styles.sections}>
      {sections
        .filter(s => s.rows.length > 0)
        .map(s => (
          <Section key={s.id} section={s} />
        ))}
    </div>
  );
}

function Section({ section }: { section: MenuSection }) {
  const headingId = useId();
  return (
    <section className={styles.section}>
      {section.label && (
        <h3 id={headingId} className={styles.heading}>
          {section.label}
        </h3>
      )}
      <ul
        className={styles.card}
        data-tint={section.tint}
        aria-labelledby={section.label ? headingId : undefined}
      >
        {section.rows.map(row => (
          <li key={row.id}>
            {row.kind === 'link' ? <LinkRow row={row} /> : <ControlRow row={row} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Chip({ icon }: { icon: IconName }) {
  return (
    <span className={styles.chip}>
      <Icon name={icon} size={18} />
    </span>
  );
}

function LinkRow({ row }: { row: Extract<MenuRow, { kind: 'link' }> }) {
  const count = menuCount(row.count);
  return (
    <button type="button" className={styles.row} data-tone={row.tone} onClick={row.onSelect}>
      <Chip icon={row.icon} />
      <span className={styles.label}>{row.label}</span>
      {count && (
        <span className={styles.count} data-tone={count.tone}>
          <span className={styles.number}>{count.number}</span>
          {count.word && ` ${count.word}`}
        </span>
      )}
      {row.chevron !== false && (
        <span className={styles.chevron} data-chevron>
          <Icon name="chevron-right" size={16} />
        </span>
      )}
    </button>
  );
}

function ControlRow({ row }: { row: Extract<MenuRow, { kind: 'control' }> }) {
  return (
    <div className={styles.row} data-control>
      <Chip icon={row.icon} />
      <span className={styles.label}>{row.label}</span>
      <span className={styles.control}>{row.control}</span>
    </div>
  );
}
