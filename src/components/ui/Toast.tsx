/**
 * Toast: short, self-dismissing feedback after an action ("Party saved").
 *
 * Wrap the app in `ToastProvider`; call `useToast().show(message, tone?)`.
 * Toasts announce politely and never take focus. Outside a provider `show`
 * does nothing, so components stay testable on their own.
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconButton } from './IconButton';
import styles from './Toast.module.css';

export type ToastTone = 'success' | 'danger' | 'info';

type ToastItem = { id: number; message: string; tone: ToastTone };

type ToastApi = { show: (message: string, tone?: ToastTone) => void };

const ToastContext = createContext<ToastApi>({ show: () => {} });

const DURATION_MS = 4000;
const MAX_VISIBLE = 3;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems(list => list.filter(t => t.id !== id));
  }, []);

  const show = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      const id = nextId.current++;
      setItems(list => [...list, { id, message, tone }].slice(-MAX_VISIBLE));
      setTimeout(() => dismiss(id), DURATION_MS);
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
            <div key={t.id} role="status" className={`${styles.toast} ${styles[t.tone]}`}>
              <span className={styles.message}>{t.message}</span>
              <IconButton
                label="Dismiss"
                icon="close"
                size="sm"
                onClick={() => dismiss(t.id)}
              />
            </div>
          ))}
        </div>,
        document.body
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  return useContext(ToastContext);
}
