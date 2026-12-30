/**
 * @file Phone top bar: the page title on the left; on the right of a section its "New" button and
 * notifications, on Home also the business and the account (both are at the top of the Menu too). A record's
 * page shows its name alone. Each control opens its bottom sheet through the `?panel=` marker
 * (`usePhonePanel`).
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
import { ActionsSlotSetterContext, usePageTitle } from './pageTitle';
import { PhoneBackButton } from './PhoneBackButton';
import { usePhonePanel } from './usePhonePanel';
import styles from './PhoneTopBar.module.css';

export function PhoneTopBar() {
  const { pathname } = useLocation();
  const pageTitle = usePageTitle();
  const { user } = useAuth();
  const { currentBusiness } = useCurrentBusiness();
  const { open } = usePhonePanel();
  const setActionsSlot = useContext(ActionsSlotSetterContext);
  const { data: countData } = useGetUnreadCountQuery(undefined, { pollingInterval: 30000 });
  const unread = countData?.data?.count ?? 0;

  const isHome = pathname === '/';
  // A record or form (/bills/42): its name gets the whole bar
  const isRecord = pathname.split('/').filter(Boolean).length > 1;
  const title = isHome ? 'Home' : (pageTitle ?? sectionLabelFor(pathname) ?? '');

  return (
    <header className={styles.bar}>
      {/* Back on every screen but Home; a page's BackLink only sets where it goes. */}
      <div className={styles.back}>
        <PhoneBackButton />
      </div>
      <span className={styles.title}>{title}</span>
      <div className={styles.actions}>
        {/* The page's "New" button lands here from PageHeader. */}
        <div ref={setActionsSlot} className={styles.pageActions} />
        {isHome && currentBusiness && (
          <IconButton label={currentBusiness.name} onClick={() => open('business')}>
            <Avatar variant="business" initials={businessInitials(currentBusiness.name)} />
          </IconButton>
        )}
        {!isRecord && (
          <IconButton
            icon="bell"
            label={`Notifications${unread > 0 ? `, ${unread} unread` : ''}`}
            badge={unread > 0}
            onClick={() => open('notifications')}
          />
        )}
        {isHome && (
          <IconButton label="Account" onClick={() => open('profile')}>
            <Avatar initials={userInitials(user)} />
          </IconButton>
        )}
      </div>
    </header>
  );
}
