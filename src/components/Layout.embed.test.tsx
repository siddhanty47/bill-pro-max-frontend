import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { http } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders, signedInWithRole } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { Layout } from './Layout';
import { PageHeader } from './ui';
import { PHONE_QUERY } from '../hooks/useMediaQuery';

vi.mock('socket.io-client', () => ({
  io: () => ({ on: vi.fn(), off: vi.fn(), disconnect: vi.fn() }),
}));
vi.mock('../lib/embed', () => ({ isEmbedded: () => true }));

if (!Element.prototype.scrollTo) Element.prototype.scrollTo = () => {};

describe('Layout (embedded)', () => {
  it('embedded layout hides the assistant button and panel', async () => {
    vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {});
    server.use(
      http.get(apiUrl('/businesses'), () =>
        ok([
          {
            _id: 'biz-1',
            name: 'Sharma Scaffolding',
            ownerUserId: 'user-1',
            settings: {},
            isActive: true,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      ),
      http.get(apiUrl('/businesses/:businessId/search/index'), () =>
        ok({
          version: 'v1',
          capabilities: { entities: true, bills: true, challans: true },
          rows: [],
        })
      )
    );
    renderWithProviders(
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<p>home</p>} />
        </Route>
      </Routes>,
      { preloadedState: signedInWithRole() }
    );
    expect(screen.getByText('home')).toBeInTheDocument();
    // wait until businesses load (the menu would appear by now)
    await screen.findByRole('button', { name: 'Toggle navigation' });
    await new Promise(r => setTimeout(r, 50));
    expect(screen.queryByRole('button', { name: 'Assistant' })).not.toBeInTheDocument();
    expect(screen.queryByRole('complementary', { name: 'AI assistant' })).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    // the parent header has these; the frame keeps only the menu button
    const header = screen.getAllByRole('banner')[0];
    expect(within(header).getAllByRole('button')).toEqual([
      screen.getByRole('button', { name: 'Toggle navigation' }),
    ]);
    expect(within(header).queryByRole('combobox')).not.toBeInTheDocument();
    expect(within(header).queryByText('Bill Pro Max')).not.toBeInTheDocument();
    // the parent owns the business: switching it inside the frame would split the two
    expect(screen.queryByRole('button', { name: 'Sharma Scaffolding' })).not.toBeInTheDocument();
  });

  it('keeps page titles visible in the narrow AI-mode frame (no phone top bar there)', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query === PHONE_QUERY,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }))
    );
    renderWithProviders(
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<PageHeader title="Bills" />} />
        </Route>
      </Routes>,
      { preloadedState: signedInWithRole() }
    );
    expect(screen.getByRole('heading', { name: 'Bills', level: 1 }).className).not.toMatch(
      /srOnly/
    );
    vi.unstubAllGlobals();
  });
});
