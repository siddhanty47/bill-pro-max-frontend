/**
 * Holds the browser's `beforeinstallprompt` event from app start (main.tsx), so the
 * "Install app" item works even when Chrome fired it before login, while the account menu
 * didn't exist yet. Read through useInstallPrompt (docs/features/pwa.md).
 */
export type InstallPromptEvent = Event & { prompt: () => Promise<void> };
export type InstallPromptState = { event: InstallPromptEvent | null; installed: boolean };

let state: InstallPromptState = { event: null, installed: false };
let detach: (() => void) | null = null;
const listeners = new Set<() => void>();

function set(next: InstallPromptState) {
  state = next;
  listeners.forEach(l => l());
}

/** Start listening (once). Call before the app renders. */
export function captureInstallPrompt(): void {
  if (detach) return;
  const onPrompt = (e: Event) => {
    e.preventDefault();
    set({ ...state, event: e as InstallPromptEvent });
  };
  const onInstalled = () => set({ event: null, installed: true });
  window.addEventListener('beforeinstallprompt', onPrompt);
  window.addEventListener('appinstalled', onInstalled);
  detach = () => {
    window.removeEventListener('beforeinstallprompt', onPrompt);
    window.removeEventListener('appinstalled', onInstalled);
  };
}

export function getInstallPrompt(): InstallPromptState {
  return state;
}

/** The saved event can be used once: drop it after prompting. */
export function clearInstallPrompt(): void {
  set({ ...state, event: null });
}

export function subscribeInstallPrompt(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Tests only: detach listeners and forget state. */
export function resetInstallPromptStore(): void {
  detach?.();
  detach = null;
  listeners.clear();
  state = { event: null, installed: false };
}
