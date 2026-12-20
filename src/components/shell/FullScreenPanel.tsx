/**
 * @file A phone panel covering the page (Menu, Search): a header with a back arrow and a title (or
 * custom header content), then a scrolling body. The bottom bar stays visible and usable, so the
 * dialog is not modal; while the on-screen keyboard is open the panel covers the bar and fits the
 * space above the keyboard (`useKeyboardFrame`). Locks the page scroll while open; Escape closes it.
 */
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconButton } from '../ui';
import { useKeyboardFrame } from '../../hooks/useKeyboardFrame';
import styles from './FullScreenPanel.module.css';

export type FullScreenPanelProps = {
  title: string;
  onClose: () => void;
  /** Replaces the visible title (Search puts its input here); `title` still names the dialog. */
  headerContent?: ReactNode;
  children: ReactNode;
};

export function FullScreenPanel({ title, onClose, headerContent, children }: FullScreenPanelProps) {
  useKeyboardFrame(true);
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!panelRef.current?.contains(document.activeElement)) panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      onCloseRef.current();
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return createPortal(
    <div
      ref={panelRef}
      className={styles.panel}
      role="dialog"
      aria-labelledby={headerContent ? undefined : titleId}
      aria-label={headerContent ? title : undefined}
      tabIndex={-1}
    >
      <div className={styles.frame}>
        <div className={styles.header}>
          <IconButton label="Close" icon="arrow-left" onClick={onClose} />
          {headerContent ?? (
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
          )}
        </div>
        <div className={styles.body}>{children}</div>
      </div>
    </div>,
    document.body
  );
}
