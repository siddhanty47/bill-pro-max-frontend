import { createContext, useContext } from 'react';

export type ToastTone = 'success' | 'danger' | 'info' | 'warning';

/** A button on the toast (e.g. Undo); clicking it runs `onClick` and closes the toast */
export type ToastAction = { label: string; onClick: () => void };

export type ToastOptions = { action?: ToastAction };

export type ToastApi = {
  show: (message: string, tone?: ToastTone, options?: ToastOptions) => void;
};

/** Default: no provider → `show` does nothing. */
export const ToastContext = createContext<ToastApi>({ show: () => {} });

export function useToast(): ToastApi {
  return useContext(ToastContext);
}
