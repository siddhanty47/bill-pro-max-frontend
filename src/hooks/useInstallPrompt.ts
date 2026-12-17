/**
 * How this browser can install the app:
 * - 'prompt': Chrome/Edge fired `beforeinstallprompt` (kept from app start by installPromptStore);
 *   `install()` shows the browser dialog.
 * - 'ios': Safari on iPhone/iPad; the user adds it from the Share sheet (we show a hint).
 * - 'none': already installed, or the browser can't install.
 */
import { useCallback, useState, useSyncExternalStore } from 'react';
import { isIosSafari, isStandalone } from '../lib/pwaPlatform';
import {
  clearInstallPrompt,
  getInstallPrompt,
  subscribeInstallPrompt,
} from '../lib/installPromptStore';

export type InstallMode = 'prompt' | 'ios' | 'none';

export function useInstallPrompt(): { mode: InstallMode; install: () => Promise<void> } {
  const [standalone] = useState(isStandalone);
  const [ios] = useState(() => isIosSafari(navigator.userAgent));
  const { event, installed } = useSyncExternalStore(subscribeInstallPrompt, getInstallPrompt);

  const install = useCallback(async () => {
    if (!event) return;
    clearInstallPrompt();
    await event.prompt();
  }, [event]);

  let mode: InstallMode = 'none';
  if (!standalone && !installed) {
    if (event) mode = 'prompt';
    else if (ios) mode = 'ios';
  }
  return { mode, install };
}
