import type { ReactNode } from 'react';
import { PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { PhoneActionBar } from './PhoneActionBar';
import { Fab, type FabProps } from './Fab';
import { useSetPageTitle } from '../shell/pageTitle';
import styles from './PageHeader.module.css';

export type PageHeaderProps = {
  title: string;
  /** Muted line under the title. Only for context shown nowhere else on the page. */
  subtitle?: ReactNode;
  /** Secondary actions (a "More" `ActionMenu`, filters…); stay in the header on phones */
  actions?: ReactNode;
  /** The page's main action button(s), e.g. "New challan": last in the header, or the bottom bar on phones */
  primary?: ReactNode;
  /** Shown beside the title, e.g. a `StatusChip` on a detail page. */
  badge?: ReactNode;
  /** List pages: on phones the create action becomes a floating + button (replaces `primary` there). */
  fab?: FabProps;
};

export function PageHeader({ title, subtitle, actions, primary, badge, fab }: PageHeaderProps) {
  const phone = useMediaQuery(PHONE_QUERY);
  const inTopBar = useSetPageTitle(title) && phone;
  // On phones the shell's top bar shows the title; keep the heading for screen readers.
  const titleClass = inTopBar ? `${styles.title} ${styles.srOnly}` : styles.title;
  const inHeader = phone
    ? actions
    : (actions || primary) && (
        <>
          {actions}
          {primary}
        </>
      );
  return (
    <>
      <header className={styles.header}>
        <div className={styles.heading}>
          {badge ? (
            <div className={styles.titleRow}>
              <h1 className={titleClass}>{title}</h1>
              {badge}
            </div>
          ) : (
            <h1 className={titleClass}>{title}</h1>
          )}
          {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        </div>
        {inHeader && <div className={styles.actions}>{inHeader}</div>}
      </header>
      {phone && fab && <Fab {...fab} />}
      {phone && !fab && primary && <PhoneActionBar>{primary}</PhoneActionBar>}
    </>
  );
}
