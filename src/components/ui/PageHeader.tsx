import { useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { PhoneActionBar } from './PhoneActionBar';
import { CreateButton, type CreateButtonProps } from './CreateButton';
import { BackSettersContext, usePageActionsSlot, useSetPageTitle } from '../shell/pageTitle';
import { useCardActive } from '../recordCard';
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
  /** List pages: on phones the create action is a "New" button in the top bar (replaces `primary` there). */
  create?: CreateButtonProps;
};

export function PageHeader({
  title,
  titleContent,
  subtitle,
  actions,
  primary,
  badge,
  create,
}: PageHeaderProps) {
  const phone = useMediaQuery(PHONE_QUERY);
  // Inside the app shell: back on every screen but Home, unless the page has its own BackLink
  const inShell = !!useContext(BackSettersContext);
  // Not for a page behind the open record (RecordDeck)
  const active = useCardActive();
  // Lets a back control on the next screen name this one
  useRecordPageTitle(active ? title : undefined);
  const inTopBar = useSetPageTitle(title, active) && phone;
  // On phones the shell's top bar shows the title; keep the heading for screen readers.
  const titleClass = inTopBar ? `${styles.title} ${styles.srOnly}` : styles.title;
  // Phone shell: the create button (and any page action) sits in the top bar, so a title-only header takes no room.
  const slot = usePageActionsSlot();
  const actionsInBar = inTopBar && !!slot;
  const phoneActions = (actions || create) && (
    <>
      {actions}
      {create && <CreateButton {...create} />}
    </>
  );
  const inHeader = phone
    ? !actionsInBar && phoneActions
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
      {active && actionsInBar && phoneActions && createPortal(phoneActions, slot)}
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
      {phone && !create && primary && <PhoneActionBar>{primary}</PhoneActionBar>}
    </>
  );
}
