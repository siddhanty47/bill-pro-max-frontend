/**
 * @file The current business as a switch, shown on Home (DashboardPage).
 * - `BusinessTitleMenu` (desktop): the page title is a menu button: Settings, Add business, then
 *   "Switch business" with the other businesses (same choices as the header's business menu).
 * - `BusinessCard` (phones): a full-width card under the top bar with the business name in large
 *   type, so it is clear at first sight which business is open; a tap opens the business sheet.
 */
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { businessInitials } from '../../utils/businessInitials';
import { Avatar, Icon, Menu, MenuDivider, MenuItem, MenuLabel } from '../ui';
import { useInPhoneShell } from './pageTitle';
import { usePhonePanel } from './usePhonePanel';
import styles from './BusinessSwitch.module.css';

export function BusinessTitleMenu({ onAddBusiness }: { onAddBusiness: () => void }) {
  const { businesses, currentBusiness, selectBusiness } = useCurrentBusiness();
  if (!currentBusiness) return null;
  const others = businesses.filter(b => b._id !== currentBusiness._id);
  return (
    <Menu
      className={styles.titleMenu}
      align="start"
      aria-label="Business"
      trigger={props => (
        <button type="button" className={styles.titleButton} {...props}>
          {currentBusiness.name}
          <Icon
            name="chevron-down"
            size={20}
            className={props['aria-expanded'] ? styles.chevronOpen : styles.chevron}
          />
        </button>
      )}
    >
      <MenuItem to="/business">Settings</MenuItem>
      <MenuItem onSelect={onAddBusiness}>Add business</MenuItem>
      {others.length > 0 && (
        <>
          <MenuDivider />
          <MenuLabel>Switch business</MenuLabel>
          {others.map(b => (
            <MenuItem key={b._id} onSelect={() => selectBusiness(b._id)}>
              {b.name}
            </MenuItem>
          ))}
        </>
      )}
    </Menu>
  );
}

/** `compact`: a slim title row (Home) instead of the bordered card */
export function BusinessCard({ compact = false }: { compact?: boolean } = {}) {
  const { currentBusiness } = useCurrentBusiness();
  const { open } = usePhonePanel();
  // The sheet it opens lives in the phone shell (not in the embedded AI-mode frame).
  const inShell = useInPhoneShell();
  if (!inShell || !currentBusiness) return null;
  return (
    <button
      type="button"
      className={compact ? `${styles.card} ${styles.compact}` : styles.card}
      aria-haspopup="dialog"
      onClick={() => open('business')}
    >
      <Avatar variant="business" initials={businessInitials(currentBusiness.name)} />
      <span className={styles.cardText}>
        {!compact && <span className={styles.cardLabel}>Business</span>}
        <span className={styles.cardName}>{currentBusiness.name}</span>
      </span>
      <Icon name="chevron-down" size={20} className={styles.chevron} />
    </button>
  );
}
