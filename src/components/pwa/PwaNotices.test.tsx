import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { PwaNotices } from './PwaNotices';

describe('PwaNotices', () => {
  it('stacks the update bar in one region', () => {
    vi.mocked(useRegisterSW).mockReturnValue({
      needRefresh: [true, vi.fn()],
      offlineReady: [false, vi.fn()],
      updateServiceWorker: vi.fn(async () => {}),
    });
    render(<PwaNotices />);
    const region = screen.getByRole('region', { name: 'App status' });
    expect(region).toContainElement(screen.getByText('New version available'));
  });
});

describe('PwaNotices offline', () => {
  it('stacks the offline banner in the same region', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(<PwaNotices />);
    expect(screen.getByRole('region', { name: 'App status' })).toHaveTextContent("You're offline");
  });
});
