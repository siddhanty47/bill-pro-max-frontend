import { createContext, useContext } from 'react';

export type ToastTone = 'success' | 'danger' | 'info';

export type ToastApi = { show: (message: string, tone?: ToastTone) => void };

/** Default: no provider → `show` does nothing. */
export const ToastContext = createContext<ToastApi>({ show: () => {} });

export function useToast(): ToastApi {
  return useContext(ToastContext);
}
