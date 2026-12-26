/**
 * CreateButton: a list page's create action on phones (`PageHeader create`), a labelled button
 * in the top bar, so it is always in the same place and never covers a row. With `choices` it
 * opens a BottomSheet to pick one (Challans: Delivery / Return / Transfer).
 */
import { useState } from 'react';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { MenuItem } from './Menu';
import styles from './CreateButton.module.css';

export type CreateChoice = { id: string; label: string; onSelect: () => void };

export type CreateButtonProps = {
  /** Accessible name, e.g. "Add item"; the button itself reads "New" */
  label: string;
  onClick?: () => void;
  /** Router path: the button becomes a link */
  to?: string;
  /** Two or more create actions: tapping opens a sheet listing them */
  choices?: CreateChoice[];
};

export function CreateButton({ label, onClick, to, choices }: CreateButtonProps) {
  const [sheetOpen, setSheetOpen] = useState(false);

  if (to) {
    return (
      <Button
        variant="primary"
        size="sm"
        icon="plus"
        to={to}
        aria-label={label}
        className={styles.create}
      >
        New
      </Button>
    );
  }

  return (
    <>
      <Button
        variant="primary"
        size="sm"
        icon="plus"
        aria-label={label}
        className={styles.create}
        onClick={() => (choices ? setSheetOpen(true) : onClick?.())}
      >
        New
      </Button>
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
