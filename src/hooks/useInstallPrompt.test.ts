import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useInstallPrompt } from './useInstallPrompt';
import { captureInstallPrompt, resetInstallPromptStore } from '../lib/installPromptStore';
import { isIosSafari, isStandalone } from '../lib/pwaPlatform';

vi.mock('../lib/pwaPlatform', () => ({ isStandalone: vi.fn(), isIosSafari: vi.fn() }));

function setPlatform({ standalone = false, iosSafari = false } = {}) {
  vi.mocked(isStandalone).mockReturnValue(standalone);
  vi.mocked(isIosSafari).mockReturnValue(iosSafari);
}

function fireBeforeInstallPrompt() {
  const prompt = vi.fn(async () => {});
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt,
    userChoice: Promise.resolve({ outcome: 'accepted' as const }),
  });
  act(() => {
    window.dispatchEvent(event);
  });
  return { prompt, event };
}

describe('useInstallPrompt', () => {
  beforeEach(() => captureInstallPrompt());
  afterEach(() => resetInstallPromptStore());

  it('uses an event fired before the hook mounted (e.g. on the login page)', () => {
    setPlatform();
    fireBeforeInstallPrompt();
    const { result } = renderHook(() => useInstallPrompt());
    expect(result.current.mode).toBe('prompt');
  });

  it('prompt mode after beforeinstallprompt', async () => {
    setPlatform();
    const { result } = renderHook(() => useInstallPrompt());
    expect(result.current.mode).toBe('none');

    const { prompt, event } = fireBeforeInstallPrompt();
    expect(event.defaultPrevented).toBe(true);
    expect(result.current.mode).toBe('prompt');

    await act(async () => {
      await result.current.install();
    });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(result.current.mode).toBe('none');
  });

  it('ios mode on iPhone Safari', () => {
    setPlatform({ iosSafari: true });
    const { result } = renderHook(() => useInstallPrompt());
    expect(result.current.mode).toBe('ios');
  });

  it('hides when standalone', () => {
    setPlatform({ standalone: true, iosSafari: true });
    const { result } = renderHook(() => useInstallPrompt());
    fireBeforeInstallPrompt();
    expect(result.current.mode).toBe('none');
  });

  it('hides when unsupported', () => {
    setPlatform();
    const { result } = renderHook(() => useInstallPrompt());
    expect(result.current.mode).toBe('none');
  });

  it('hides after appinstalled', () => {
    setPlatform();
    const { result } = renderHook(() => useInstallPrompt());
    fireBeforeInstallPrompt();
    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });
    expect(result.current.mode).toBe('none');
  });
});
