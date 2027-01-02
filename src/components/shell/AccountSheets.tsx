/**
 * @file The phone top bar's sheets: business (settings, switch; opened from Home) and
 * notifications. Rows reuse the kit menu items so they match the desktop menus.
 */
import { useAccess } from '../../access/AccessContext';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { useGetUnreadCountQuery } from '../../api/notificationApi';
import { NotificationList } from '../NotificationBell';
import { BottomSheet, MenuDivider, MenuItem, MenuLabel } from '../ui';
import { usePhonePanel } from './usePhonePanel';
import { useSwitchBusiness } from './useSwitchBusiness';
import styles from './AccountSheets.module.css';

type SheetProps = { isOpen: boolean; onClose: () => void };

export function BusinessSheet({ isOpen, onClose }: SheetProps) {
  const { businesses, currentBusiness } = useCurrentBusiness();
  const { goFromPanel } = usePhonePanel();
  const switchTo = useSwitchBusiness();
  const { manages } = useAccess();
  if (!currentBusiness) return null;
  const others = businesses.filter(b => b._id !== currentBusiness._id);
  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title={currentBusiness.name}>
      <div role="menu" aria-label="Business" className={styles.list}>
        {manages && <MenuItem onSelect={() => goFromPanel('/business')}>Settings</MenuItem>}
        <MenuItem onSelect={() => goFromPanel('/business/new')}>Add business</MenuItem>
        {others.length > 0 && (
          <>
            <MenuDivider />
            <MenuLabel>Switch business</MenuLabel>
            {others.map(b => (
              <MenuItem key={b._id} onSelect={() => switchTo(b._id)}>
                {b.name}
              </MenuItem>
            ))}
          </>
        )}
      </div>
    </BottomSheet>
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
