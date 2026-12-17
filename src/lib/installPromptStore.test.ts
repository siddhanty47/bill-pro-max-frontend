import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  captureInstallPrompt,
  getInstallPrompt,
  resetInstallPromptStore,
  subscribeInstallPrompt,
} from './installPromptStore';

function fire(type: string) {
  const event = Object.assign(new Event(type, { cancelable: true }), { prompt: vi.fn() });
  window.dispatchEvent(event);
  return event;
}

describe('installPromptStore', () => {
  afterEach(() => resetInstallPromptStore());

  it('keeps the event fired before any component mounts', () => {
    captureInstallPrompt();
    const event = fire('beforeinstallprompt');
    expect(event.defaultPrevented).toBe(true);
    expect(getInstallPrompt().event).toBe(event);
  });

  it('notifies subscribers and marks installed on appinstalled', () => {
    captureInstallPrompt();
    const listener = vi.fn();
    subscribeInstallPrompt(listener);
    fire('beforeinstallprompt');
    fire('appinstalled');
    expect(listener).toHaveBeenCalledTimes(2);
    expect(getInstallPrompt()).toEqual({ event: null, installed: true });
  });

  it('attaches listeners once', () => {
    captureInstallPrompt();
    captureInstallPrompt();
    const listener = vi.fn();
    subscribeInstallPrompt(listener);
    fire('beforeinstallprompt');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
