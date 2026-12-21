import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { http } from 'msw';
import { NotBilledNotice } from './NotBilledNotice';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';

const counts = (body: object) =>
  server.use(http.get(apiUrl('/businesses/biz-1/dashboard/nav-counts'), () => ok(body)));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-01T09:00:00+05:30'));
});
afterEach(() => vi.useRealTimers());

describe('NotBilledNotice', () => {
  it('says how many sites last month were not billed and links to them', async () => {
    counts({ notBilledLastMonth: 5 });
    renderWithProviders(<NotBilledNotice businessId="biz-1" />, { preloadedState: signedIn() });
    expect(await screen.findByText(/5 sites not billed for November/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Review' })).toHaveAttribute(
      'href',
      '/bills?tab=not-billed&month=2026-11'
    );
  });

  it('says site for one', async () => {
    counts({ notBilledLastMonth: 1 });
    renderWithProviders(<NotBilledNotice businessId="biz-1" />, { preloadedState: signedIn() });
    expect(await screen.findByText(/1 site not billed for November/)).toBeVisible();
  });

  it('shows nothing at 0 or without bill read', async () => {
    counts({ notBilledLastMonth: 0, inventory: 1 });
    const { unmount } = renderWithProviders(<NotBilledNotice businessId="biz-1" />, {
      preloadedState: signedIn(),
    });
    await new Promise(r => setTimeout(r, 50));
    expect(screen.queryByRole('status')).toBeNull();
    unmount();
    counts({ inventory: 1 });
    renderWithProviders(<NotBilledNotice businessId="biz-1" />, { preloadedState: signedIn() });
    await new Promise(r => setTimeout(r, 50));
    expect(screen.queryByText(/not billed/)).toBeNull();
  });
});
