/**
 * How this browser can install the app:
 * - 'prompt': Chrome/Edge fired `beforeinstallprompt`; `install()` shows the browser dialog.
 * - 'ios': Safari on iPhone/iPad; the user adds it from the Share sheet (we show a hint).
 * - 'none': already installed, or the browser can't install.
 */
import { useCallback, useEffect, useState } from 'react';
import { isIosSafari, isStandalone } from '../lib/pwaPlatform';

type InstallPromptEvent = Event & { prompt: () => Promise<void> };
export type InstallMode = 'prompt' | 'ios' | 'none';

export function useInstallPrompt(): { mode: InstallMode; install: () => Promise<void> } {
  const [standalone] = useState(isStandalone);
  const [ios] = useState(() => isIosSafari(navigator.userAgent));
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!promptEvent) return;
    setPromptEvent(null);
    await promptEvent.prompt();
  }, [promptEvent]);

  let mode: InstallMode = 'none';
  if (!standalone && !installed) {
    if (promptEvent) mode = 'prompt';
    else if (ios) mode = 'ios';
  }
  return { mode, install };
}
