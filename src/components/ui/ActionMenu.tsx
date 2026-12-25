/**
 * ActionMenu: the "More actions" (⋯) overflow for a page's secondary actions.
 * Desktop opens the kit Menu; phones open a BottomSheet with one 44px row per action.
 * Destructive (`tone: 'danger'`) items always come last, after a divider.
 * A disabled item stays focusable and shows why (`disabledReason`).
 */
import { useState, type ReactNode } from 'react';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { IconButton } from './IconButton';
import { Menu, MenuDivider, MenuItem } from './Menu';
import { PHONE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import styles from './ActionMenu.module.css';

export type ActionItem = {
  id: string;
  label: string;
  onSelect: () => void;
  icon?: IconName;
  /** One or two words for a phone tile, when `label` is longer */
  short?: string;
  tone?: 'danger';
  disabled?: boolean;
  /** Why the action is unavailable; shown as a hint */
  disabledReason?: string;
};

export type ActionMenuProps = {
  items: ActionItem[];
  /** Trigger's accessible name (default "More actions") */
  label?: string;
  /** Desktop: a button reading `label` with a chevron instead of ⋯ (a page's Tools, Reports) */
  showLabel?: boolean;
  /** Phones: draws the control that opens the sheet (default the ⋯ button) */
  sheetTrigger?: (open: () => void) => ReactNode;
};

/** Safe actions first, destructive last. */
function ordered(items: ActionItem[]) {
  return {
    safe: items.filter(i => i.tone !== 'danger'),
    danger: items.filter(i => i.tone === 'danger'),
  };
}

export function ActionMenu({
  items,
  label = 'More actions',
  showLabel,
  sheetTrigger,
}: ActionMenuProps) {
  const phone = useMediaQuery(PHONE_QUERY);
  const [sheetOpen, setSheetOpen] = useState(false);
  if (items.length === 0) return null;
  const { safe, danger } = ordered(items);

  if (phone) {
    const row = (item: ActionItem) => (
      <button
        key={item.id}
        type="button"
        role="menuitem"
        aria-disabled={item.disabled || undefined}
        className={[styles.row, item.tone === 'danger' ? styles.danger : '']
          .filter(Boolean)
          .join(' ')}
        onClick={() => {
          if (item.disabled) return;
          setSheetOpen(false);
          item.onSelect();
        }}
      >
        {item.icon && <Icon name={item.icon} size={18} />}
        <span className={styles.rowText}>
          <span>{item.label}</span>
          {item.disabled && item.disabledReason && (
            <span className={styles.reason}>{item.disabledReason}</span>
          )}
        </span>
      </button>
    );
    return (
      <>
        {sheetTrigger ? (
          sheetTrigger(() => setSheetOpen(true))
        ) : (
          <IconButton label={label} icon="more" onClick={() => setSheetOpen(true)} />
        )}
        <BottomSheet isOpen={sheetOpen} onClose={() => setSheetOpen(false)} title={label}>
          <div role="menu" aria-label={label} className={styles.list}>
            {safe.map(row)}
            {safe.length > 0 && danger.length > 0 && <hr className={styles.divider} />}
            {danger.map(row)}
          </div>
        </BottomSheet>
      </>
    );
  }

  const menuItem = (item: ActionItem) => (
    <MenuItem
      key={item.id}
      tone={item.tone}
      onSelect={item.onSelect}
      aria-disabled={item.disabled || undefined}
      title={item.disabled ? item.disabledReason : undefined}
    >
      {item.label}
    </MenuItem>
  );
  return (
    <Menu
      trigger={p =>
        showLabel ? (
          <Button {...p}>
            {label}
            <Icon name="chevron-down" size={14} />
          </Button>
        ) : (
          <IconButton label={label} icon="more" {...p} />
        )
      }
    >
      {safe.map(menuItem)}
      {safe.length > 0 && danger.length > 0 && <MenuDivider />}
      {danger.map(menuItem)}
    </Menu>
  );
}
