/**
 * Test stand-in for the `virtual:pwa-register/react` module (aliased in vitest.config.ts).
 * Tests override it with `vi.mocked(useRegisterSW).mockReturnValue(...)`.
 */
import { vi } from 'vitest';

type Pair = [boolean, (value: boolean) => void];

export interface RegisterSWOptions {
  onNeedReload?: () => void;
  onRegisteredSW?: (swUrl: string, registration: ServiceWorkerRegistration | undefined) => void;
}

export interface RegisterSWResult {
  needRefresh: Pair;
  offlineReady: Pair;
  updateServiceWorker: (reloadPage?: boolean) => Promise<void>;
}

export const useRegisterSW = vi.fn<(options?: RegisterSWOptions) => RegisterSWResult>(() => ({
  needRefresh: [false, () => {}],
  offlineReady: [false, () => {}],
  updateServiceWorker: async () => {},
}));
