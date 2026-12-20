import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { UpdatePrompt } from './UpdatePrompt';
import { reloadPage } from '../../lib/reloadPage';

vi.mock('../../lib/reloadPage', () => ({ reloadPage: vi.fn() }));

const mockedRegister = vi.mocked(useRegisterSW);

function mockUpdate(needRefresh: boolean) {
  const setNeedRefresh = vi.fn();
  const updateServiceWorker = vi.fn(async () => {});
  mockedRegister.mockReturnValue({
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [false, vi.fn()],
    updateServiceWorker,
  });
  return { setNeedRefresh, updateServiceWorker };
}

describe('UpdatePrompt', () => {
  beforeEach(() => mockedRegister.mockReset());
  afterEach(() => vi.useRealTimers());

  it('renders nothing when no update', () => {
    mockUpdate(false);
    render(<UpdatePrompt />);
    expect(screen.queryByText('New version available')).toBeNull();
  });

  it('shows the toast when update is waiting', () => {
    mockUpdate(true);
    render(<UpdatePrompt />);
    expect(screen.getByText('New version available')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
  });

  it('reloads on click', async () => {
    const { updateServiceWorker } = mockUpdate(true);
    render(<UpdatePrompt />);
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(updateServiceWorker).toHaveBeenCalledTimes(1);
    expect(updateServiceWorker).toHaveBeenCalledWith(true);
  });

  it('does not reload without a click', () => {
    vi.useFakeTimers();
    const { updateServiceWorker } = mockUpdate(true);
    render(<UpdatePrompt />);
    act(() => {
      vi.advanceTimersByTime(10 * 60 * 1000);
    });
    expect(updateServiceWorker).not.toHaveBeenCalled();
  });

  it('can be dismissed', async () => {
    const { setNeedRefresh } = mockUpdate(true);
    render(<UpdatePrompt />);
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(setNeedRefresh).toHaveBeenCalledWith(false);
  });

  it('checks for updates on focus and hourly', () => {
    vi.useFakeTimers();
    mockUpdate(false);
    const update = vi.fn(async () => {});
    const { unmount } = render(<UpdatePrompt />);
    const options = mockedRegister.mock.calls[0][0];
    act(() => {
      options?.onRegisteredSW?.('/sw.js', { update } as unknown as ServiceWorkerRegistration);
    });

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(update).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(60 * 60 * 1000);
    });
    expect(update).toHaveBeenCalledTimes(2);

    unmount();
    act(() => {
      vi.advanceTimersByTime(60 * 60 * 1000);
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('does not check while the page is hidden', () => {
    mockUpdate(false);
    const update = vi.fn(async () => {});
    render(<UpdatePrompt />);
    act(() => {
      mockedRegister.mock.calls[0][0]?.onRegisteredSW?.('/sw.js', {
        update,
      } as unknown as ServiceWorkerRegistration);
    });
    const spy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(update).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('does not reload a tab that did not tap Reload (another tab updated)', () => {
    mockUpdate(true);
    render(<UpdatePrompt />);
    act(() => {
      mockedRegister.mock.calls[0][0]?.onNeedReload?.();
    });
    expect(reloadPage).not.toHaveBeenCalled();
    expect(screen.getByText('New version available')).toBeInTheDocument();
  });

  it('reloads this tab after its own Reload once the new version takes over', async () => {
    mockUpdate(true);
    render(<UpdatePrompt />);
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
    act(() => {
      mockedRegister.mock.calls.at(-1)?.[0]?.onNeedReload?.();
    });
    expect(reloadPage).toHaveBeenCalledTimes(1);
  });
});
