/**
 * Toast: short, self-dismissing feedback after an action ("Party saved").
 *
 * Wrap the app in `ToastProvider`; call `useToast().show(message, tone?, { action? })`; a toast
 * with an action (e.g. Undo) stays 6 s instead of 4.
 * Toasts announce politely and never take focus. Outside a provider `show`
 * does nothing, so components stay testable on their own.
 *
 * `pinned` holds `ToastCard`s that stay until dismissed (app status: new version, offline).
 * They share the stack, so they never overlap action toasts, and hide while a Modal is open
 * so they can't cover its footer.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import { IconButton } from './IconButton';
import { ToastContext, type ToastAction, type ToastOptions, type ToastTone } from './toastContext';
import styles from './Toast.module.css';

type ToastItem = { id: number; message: string; tone: ToastTone; action?: ToastAction };

const DURATION_MS = 4000;
/** Longer when there is a button to press (Undo) */
const ACTION_DURATION_MS = 6000;
const MAX_VISIBLE = 3;

export type ToastCardProps = {
  tone: ToastTone;
  children: ReactNode;
  /** A single button beside the message, e.g. Reload. */
  action?: ReactNode;
  onDismiss: () => void;
};

/** One toast: message, optional action, close button. Feedback after an action uses `useToast`. */
export function ToastCard({ tone, children, action, onDismiss }: ToastCardProps) {
  return (
    <div role="status" className={`${styles.toast} ${styles[tone]}`}>
      <span className={styles.message}>{children}</span>
      {action}
      <IconButton label="Dismiss" icon="close" size="sm" onClick={onDismiss} />
    </div>
  );
}

export function ToastProvider({ children, pinned }: { children: ReactNode; pinned?: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  // Auto-dismiss timers, cleared when the provider unmounts
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach(clearTimeout);
      pending.clear();
    };
  }, []);

  const dismiss = useCallback((id: number) => {
    setItems(list => list.filter(t => t.id !== id));
  }, []);

  const show = useCallback(
    (message: string, tone: ToastTone = 'success', options: ToastOptions = {}) => {
      const id = nextId.current++;
      const { action } = options;
      setItems(list => [...list, { id, message, tone, action }].slice(-MAX_VISIBLE));
      const timer = setTimeout(
        () => {
          timers.current.delete(timer);
          dismiss(id);
        },
        action ? ACTION_DURATION_MS : DURATION_MS
      );
      timers.current.add(timer);
    },
    [dismiss]
  );

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {createPortal(
        <div className={styles.region} aria-live="polite">
          {items.map(t => (
            <ToastCard
              key={t.id}
              tone={t.tone}
              onDismiss={() => dismiss(t.id)}
              action={
                t.action && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      t.action?.onClick();
                      dismiss(t.id);
                    }}
                  >
                    {t.action.label}
                  </Button>
                )
              }
            >
              {t.message}
            </ToastCard>
          ))}
          <div className={styles.pinned}>{pinned}</div>
        </div>,
        document.body
      )}
    </ToastContext.Provider>
  );
}
