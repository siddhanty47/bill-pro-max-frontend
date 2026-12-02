/**
 * PhoneActionBar: the fixed bottom bar for a page's main actions on phones (detail pages:
 * Edit + primary; list pages: the create action). Marks `<body data-action-bar>` while shown
 * so the page content and toasts leave room for it; hides while a Modal is open or a bulk
 * selection bar is showing. Render it only on phones (`PHONE_QUERY`).
 */
import { useEffect, type ReactNode } from 'react';
import styles from './PhoneActionBar.module.css';

export type PhoneActionBarProps = {
  /** Why the primary action is unavailable (touch devices have no tooltips) */
  reason?: string;
  children: ReactNode;
};

export function PhoneActionBar({ reason, children }: PhoneActionBarProps) {
  useEffect(() => {
    document.body.setAttribute('data-action-bar', reason ? 'reason' : '');
    return () => document.body.removeAttribute('data-action-bar');
  }, [reason]);

  return (
    <div className={styles.bar} role="toolbar" aria-label="Actions">
      {reason && <p className={styles.reason}>{reason}</p>}
      {children}
    </div>
  );
}
