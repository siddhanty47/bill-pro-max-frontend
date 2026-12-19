/**
 * Fab: the floating "+" create button of a list page on phones (`PageHeader fab`). Sits above
 * the phone shell's bottom bar; hides while a Modal or a bulk-selection bar is open. With
 * `choices` it opens a BottomSheet to pick one (Challans: Delivery / Return).
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BottomSheet } from './BottomSheet';
import { Icon } from './Icon';
import { MenuItem } from './Menu';
import styles from './Fab.module.css';

export type FabChoice = { id: string; label: string; onSelect: () => void };

export type FabProps = {
  /** Accessible name, e.g. "Add item" */
  label: string;
  onClick?: () => void;
  /** Router path: the button becomes a link */
  to?: string;
  /** Two or more create actions: tapping opens a sheet listing them */
  choices?: FabChoice[];
};

export function Fab({ label, onClick, to, choices }: FabProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const glyph = <Icon name="plus" size={24} />;

  if (to) {
    return (
      <Link to={to} className={styles.fab} aria-label={label}>
        {glyph}
      </Link>
    );
  }

  return (
    <>
      <button
        type="button"
        className={styles.fab}
        aria-label={label}
        onClick={() => (choices ? setSheetOpen(true) : onClick?.())}
      >
        {glyph}
      </button>
      {choices && (
        <BottomSheet isOpen={sheetOpen} onClose={() => setSheetOpen(false)} title={label}>
          <div role="menu" aria-label={label} className={styles.list}>
            {choices.map(c => (
              <MenuItem
                key={c.id}
                onSelect={() => {
                  setSheetOpen(false);
                  c.onSelect();
                }}
              >
                {c.label}
              </MenuItem>
            ))}
          </div>
        </BottomSheet>
      )}
    </>
  );
}
