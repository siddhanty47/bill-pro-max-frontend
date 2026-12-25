import { useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { PhoneActionBar } from './PhoneActionBar';
import { Fab, type FabProps } from './Fab';
import { BackSettersContext, usePageActionsSlot, useSetPageTitle } from '../shell/pageTitle';
import { DefaultBackLink } from './BackLink';
import { useRecordPageTitle } from '../../navigation/navHistory';
import styles from './PageHeader.module.css';

export type PageHeaderProps = {
  title: string;
  /** Shown in place of the title text when the header shows the title (not the phone top bar),
   * e.g. a menu button such as the dashboard's business switch. `title` stays the page name. */
  titleContent?: ReactNode;
  /** Muted line under the title. Only for context shown nowhere else on the page. */
  subtitle?: ReactNode;
  /** Secondary actions (a "More" `ActionMenu`, filters…); on phones they move into the shell's top bar */
  actions?: ReactNode;
  /** The page's main action button(s), e.g. "New challan": last in the header, or the bottom bar on phones */
  primary?: ReactNode;
  /** Shown beside the title, e.g. a `StatusChip` on a detail page. */
  badge?: ReactNode;
  /** List pages: on phones the create action becomes a floating + button (replaces `primary` there). */
  fab?: FabProps;
};

export function PageHeader({
  title,
  titleContent,
  subtitle,
  actions,
  primary,
  badge,
  fab,
}: PageHeaderProps) {
  const phone = useMediaQuery(PHONE_QUERY);
  // Inside the app shell: back on every screen but Home, unless the page has its own BackLink
  const inShell = !!useContext(BackSettersContext);
  // Lets a back control on the next screen name this one
  useRecordPageTitle(title);
  const inTopBar = useSetPageTitle(title) && phone;
  // On phones the shell's top bar shows the title; keep the heading for screen readers.
  const titleClass = inTopBar ? `${styles.title} ${styles.srOnly}` : styles.title;
  // Phone shell: page actions (⋯) sit in the top bar, so a title-only header takes no room.
  const slot = usePageActionsSlot();
  const actionsInBar = inTopBar && !!slot;
  const inHeader = phone
    ? !actionsInBar && actions
    : (actions || primary) && (
        <>
          {actions}
          {primary}
        </>
      );
  const bare = inTopBar && !badge && !subtitle && !inHeader;
  const heading = <h1 className={titleClass}>{inTopBar ? title : (titleContent ?? title)}</h1>;
  return (
    <>
      {actionsInBar && actions && createPortal(actions, slot)}
      {inShell && !phone && <DefaultBackLink className={styles.back} />}
      {bare ? (
        heading
      ) : (
        <header className={styles.header}>
          <div className={styles.heading}>
            {badge ? (
              <div className={styles.titleRow}>
                {heading}
                {badge}
              </div>
            ) : (
              heading
            )}
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          </div>
          {inHeader && <div className={styles.actions}>{inHeader}</div>}
        </header>
      )}
      {phone && fab && <Fab {...fab} />}
      {phone && !fab && primary && <PhoneActionBar>{primary}</PhoneActionBar>}
    </>
  );
}
