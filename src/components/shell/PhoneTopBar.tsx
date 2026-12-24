/**
 * @file Phone top bar: the page title on the left; business, notifications and account on the
 * right. Each control opens its bottom sheet through the `?panel=` marker (`usePhonePanel`).
 */
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { useGetUnreadCountQuery } from '../../api/notificationApi';
import { businessInitials } from '../../utils/businessInitials';
import { userInitials } from '../../utils/userInitials';
import { Avatar, IconButton } from '../ui';
import { sectionLabelFor } from './navConfig';
import { useContext } from 'react';
import { ActionsSlotSetterContext, BackSlotSetterContext, usePageTitle } from './pageTitle';
import { usePhonePanel } from './usePhonePanel';
import styles from './PhoneTopBar.module.css';

export function PhoneTopBar() {
  const { pathname } = useLocation();
  const pageTitle = usePageTitle();
  const { user } = useAuth();
  const { currentBusiness } = useCurrentBusiness();
  const { open } = usePhonePanel();
  const setActionsSlot = useContext(ActionsSlotSetterContext);
  const setBackSlot = useContext(BackSlotSetterContext);
  const { data: countData } = useGetUnreadCountQuery(undefined, { pollingInterval: 30000 });
  const unread = countData?.data?.count ?? 0;

  const title = pathname === '/' ? 'Home' : (pageTitle ?? sectionLabelFor(pathname) ?? '');

  return (
    <header className={styles.bar}>
      {/* A page's BackLink lands here as a back arrow (detail pages). */}
      <div ref={setBackSlot} className={styles.back} />
      <span className={styles.title}>{title}</span>
      <div className={styles.actions}>
        {/* The page's own actions (⋯) land here from PageHeader. */}
        <div ref={setActionsSlot} className={styles.pageActions} />
        {currentBusiness && (
          <IconButton label={currentBusiness.name} onClick={() => open('business')}>
            <Avatar variant="business" initials={businessInitials(currentBusiness.name)} />
          </IconButton>
        )}
        <IconButton
          icon="bell"
          label={`Notifications${unread > 0 ? `, ${unread} unread` : ''}`}
          badge={unread > 0}
          onClick={() => open('notifications')}
        />
        <IconButton label="Account" onClick={() => open('profile')}>
          <Avatar initials={userInitials(user)} />
        </IconButton>
      </div>
    </header>
  );
}
