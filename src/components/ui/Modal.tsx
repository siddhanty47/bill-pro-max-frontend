/**
 * Modal dialog component.
 *
 * Automatically focuses the first interactive field when opened
 * so the user can start typing immediately.
 */
import { useEffect, useId, useRef } from 'react';
import { IconButton } from './IconButton';
import styles from './Modal.module.css';

export type ModalVariant = 'delivery' | 'return';

/**
 * `form`: landscape forms. `wide`: a dialog with a side panel open (two columns).
 * `ask`: a short question, a small window on phones too.
 */
export type ModalSize = 'default' | 'form' | 'wide' | 'ask';

const SIZE_CLASS: Record<ModalSize, string> = {
  default: '',
  form: styles.formSize,
  wide: styles.wideSize,
  ask: styles.askSize,
};

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  variant?: ModalVariant;
  size?: ModalSize;
  /** Pinned below the scrolling body (e.g. a form's Cancel/Save). */
  footer?: React.ReactNode;
}

/**
 * Open dialogs, the one on top last. While there is one the body does not scroll and carries
 * `data-modal-open` (hides the phone action bar).
 */
const openDialogs: string[] = [];

const FIELD_NOT = ':not([disabled]):not([tabindex="-1"])';
const FOCUSABLE = `input${FIELD_NOT}:not([type="hidden"]), select${FIELD_NOT}, textarea${FIELD_NOT}`;

/**
 * Reusable modal dialog with optional color-coded variant
 * for distinguishing delivery (blue) and return (amber) flows.
 */
export function Modal({
  isOpen,
  onClose,
  title,
  children,
  variant,
  size = 'default',
  footer,
}: ModalProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  // Autofocus once per open, a frame later (after children mount). Skip it when the
  // user already moved focus into the dialog (e.g. an early click on a field), so
  // the frame never steals focus back.
  useEffect(() => {
    if (!isOpen) return;
    const frame = requestAnimationFrame(() => {
      // A dialog opened over this one already has the keyboard
      if (openDialogs.at(-1) !== titleId) return;
      const dialog = dialogRef.current;
      const active = document.activeElement;
      if (dialog && active && active !== dialog && dialog.contains(active)) return;
      bodyRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen, titleId]);

  // A question has no fields: the keyboard goes to its first answer, and back where it was after
  useEffect(() => {
    if (!isOpen || size !== 'ask') return;
    const before = document.activeElement;
    footerRef.current?.querySelector('button')?.focus();
    return () => {
      if (before instanceof HTMLElement) before.focus();
    };
  }, [isOpen, size]);

  useEffect(() => {
    if (!isOpen) return;
    openDialogs.push(titleId);
    document.body.setAttribute('data-modal-open', '');
    document.body.style.overflow = 'hidden';
    return () => {
      openDialogs.splice(openDialogs.indexOf(titleId), 1);
      if (openDialogs.length) return;
      document.body.removeAttribute('data-modal-open');
      document.body.style.overflow = '';
    };
  }, [isOpen, titleId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      // A dialog opened over this one goes first
      if (openDialogs.at(-1) !== titleId) return;
      // A nested widget (e.g. an open Menu) that already handled Escape calls
      // preventDefault — then only that widget closes, not the modal.
      if (e.key === 'Escape' && !e.defaultPrevented) onClose();
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose, titleId]);

  if (!isOpen) return null;

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div
        className={`${styles.modal} ${variant ? styles[variant] : ''} ${SIZE_CLASS[size]}`}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={e => e.stopPropagation()}
      >
        <div className={styles.scroll}>
          <div className={styles.header}>
            <h2 id={titleId}>{title}</h2>
            <IconButton
              label="Close"
              icon="close"
              onClick={onClose}
              className={styles.closeButton}
            />
          </div>
          <div ref={bodyRef} className={styles.body}>
            {children}
          </div>
        </div>
        {footer && (
          <div ref={footerRef} className={styles.footer}>
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
