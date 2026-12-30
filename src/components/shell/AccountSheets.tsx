/**
 * @file The phone top bar's sheets: business (settings, switch), account (theme, install,
 * log out) and notifications. Rows reuse the kit menu items so they match the desktop menus.
 */
import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { useInstallPrompt } from '../../hooks/useInstallPrompt';
import { useGetUnreadCountQuery } from '../../api/notificationApi';
import { useTheme } from '../../theme/useTheme';
import { THEME_PREFERENCES, type ThemePreference } from '../../theme/theme';
import { NotificationList } from '../NotificationBell';
import { IosInstallSheet } from '../pwa/IosInstallSheet';
import { BottomSheet, MenuDivider, MenuItem, MenuLabel } from '../ui';
import { usePhonePanel } from './usePhonePanel';
import styles from './AccountSheets.module.css';

const THEME_LABEL: Record<ThemePreference, string> = {
  system: 'Same as device',
  light: 'Light',
  dark: 'Dark',
};

type SheetProps = { isOpen: boolean; onClose: () => void };

export function BusinessSheet({ isOpen, onClose }: SheetProps) {
  const { businesses, currentBusiness, selectBusiness } = useCurrentBusiness();
  const { goFromPanel } = usePhonePanel();
  const { pathname } = useLocation();
  // The Menu opens this sheet over any page. A bill or party belongs to the business being left,
  // so switching there goes Home; a list stays put and reloads.
  const onRecord = pathname.split('/').filter(Boolean).length > 1;
  if (!currentBusiness) return null;
  const others = businesses.filter(b => b._id !== currentBusiness._id);
  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title={currentBusiness.name}>
      <div role="menu" aria-label="Business" className={styles.list}>
        <MenuItem onSelect={() => goFromPanel('/business')}>Settings</MenuItem>
        <MenuItem onSelect={() => goFromPanel('/?new=business')}>Add business</MenuItem>
        {others.length > 0 && (
          <>
            <MenuDivider />
            <MenuLabel>Switch business</MenuLabel>
            {others.map(b => (
              <MenuItem
                key={b._id}
                onSelect={() => {
                  selectBusiness(b._id);
                  if (onRecord) goFromPanel('/');
                  else onClose();
                }}
              >
                {b.name}
              </MenuItem>
            ))}
          </>
        )}
      </div>
    </BottomSheet>
  );
}

export function ProfileSheet({ isOpen, onClose }: SheetProps) {
  const { user, logout } = useAuth();
  const { preference, setPreference } = useTheme();
  const installPrompt = useInstallPrompt();
  const [iosSheet, setIosSheet] = useState(false);
  return (
    <>
      <BottomSheet isOpen={isOpen} onClose={onClose} title="Account">
        <div role="menu" aria-label="Account" className={styles.list}>
          {user?.email && <MenuLabel>{user.email}</MenuLabel>}
          {user?.email && <MenuDivider />}
          <MenuLabel>Theme</MenuLabel>
          {THEME_PREFERENCES.map(pref => (
            <MenuItem
              key={pref}
              unread={pref === preference}
              aria-current={pref === preference ? 'true' : undefined}
              onSelect={() => setPreference(pref)}
            >
              {THEME_LABEL[pref]}
            </MenuItem>
          ))}
          <MenuDivider />
          {installPrompt.mode !== 'none' && (
            <MenuItem
              onSelect={() =>
                installPrompt.mode === 'ios' ? setIosSheet(true) : void installPrompt.install()
              }
            >
              Install app
            </MenuItem>
          )}
          <MenuItem onSelect={() => void logout()}>Log out</MenuItem>
        </div>
      </BottomSheet>
      <IosInstallSheet isOpen={iosSheet} onClose={() => setIosSheet(false)} />
    </>
  );
}

export function NotificationsSheet({ isOpen, onClose }: SheetProps) {
  const { data } = useGetUnreadCountQuery(undefined, { pollingInterval: 30000 });
  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title="Notifications">
      <div role="menu" aria-label="Notifications" className={styles.list}>
        {isOpen && <NotificationList unreadCount={data?.data?.count ?? 0} onDone={onClose} />}
      </div>
    </BottomSheet>
  );
}
