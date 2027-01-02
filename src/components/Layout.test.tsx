import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { http } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { readCss } from '../test/readCss';
import { apiUrl, ok } from '../test/msw/handlers';
import type { RootState } from '../store';
import type { Business, User } from '../types';
import { Layout } from './Layout';
import { useInstallPrompt } from '../hooks/useInstallPrompt';

vi.mock('../hooks/useInstallPrompt', () => ({
  useInstallPrompt: vi.fn(() => ({ mode: 'none', install: vi.fn() })),
}));

// The WebSocket client talks to a real server; keep it offline in tests.
vi.mock('socket.io-client', () => ({
  io: () => ({ on: vi.fn(), off: vi.fn(), disconnect: vi.fn() }),
}));

// AssistantPanel scrolls its message list; jsdom has no Element.scrollTo.
if (!Element.prototype.scrollTo) Element.prototype.scrollTo = () => {};

function makeBusiness(id: string, name: string): Business {
  return {
    _id: id,
    name,
    ownerUserId: 'user-1',
    settings: {} as Business['settings'],
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function setup({
  counts,
  businesses = [
    makeBusiness('biz-1', 'Sharma Scaffolding'),
    makeBusiness('biz-2', 'Gupta Rentals'),
  ],
  route = '/',
}: { businesses?: Business[]; route?: string; counts?: Record<string, number> } = {}) {
  if (counts) {
    server.use(http.get(apiUrl('/businesses/:businessId/dashboard/nav-counts'), () => ok(counts)));
  }
  server.use(
    http.get(apiUrl('/businesses'), () => ok(businesses)),
    http.get(apiUrl('/businesses/:businessId/search/index'), () =>
      ok({ version: 'v1', capabilities: { entities: true, bills: true, challans: true }, rows: [] })
    )
  );
  const base = signedIn('biz-1');
  const user: User = {
    id: 'user-1',
    username: 'sid',
    email: 'sid@example.com',
    name: 'Sid Yadav',
    firstName: 'Sid',
    lastName: 'Yadav',
    roles: [],
    businessIds: ['biz-1'],
  };
  const preloadedState: Partial<RootState> = {
    ...base,
    auth: { ...(base.auth as RootState['auth']), user },
  };
  return renderWithProviders(
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<p>home</p>} />
        <Route path="bills" element={<p>bills</p>} />
        <Route path="business" element={<p>business settings</p>} />
      </Route>
    </Routes>,
    { preloadedState, route }
  );
}

describe('Layout for the employee role', () => {
  it('loads no nav counts or search index and shows only My attendance', async () => {
    const hits: string[] = [];
    server.use(
      http.get(apiUrl('/businesses/biz-1/members/me'), () =>
        ok({ role: 'employee', userId: 'user-1', employeeId: 'e1' })
      ),
      http.get(apiUrl('/businesses/:businessId/dashboard/nav-counts'), () => {
        hits.push('nav-counts');
        return ok({});
      })
    );
    setup();
    server.use(
      http.get(apiUrl('/businesses/:businessId/search/index'), () => {
        hits.push('search');
        return ok({ version: 'v1', capabilities: {}, rows: [] });
      })
    );
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(await within(nav).findByRole('link', { name: 'My attendance' })).toBeInTheDocument();
    await new Promise(r => setTimeout(r, 50));
    expect(within(nav).queryByRole('link', { name: /Dashboard/ })).toBeNull();
    expect(hits).toEqual([]);
  });
});

describe('Layout', () => {
  it('uses the kit Brand with a collapsible wordmark', () => {
    setup();
    const word = screen.getByText('Bill Pro Max');
    expect(word).toHaveClass('collapsible');
    expect(word.parentElement).toHaveClass('brand', 'md');
  });

  it('goes Home from the header logo, which rolls once', async () => {
    const { user } = setup();
    const logo = screen.getByRole('link', { name: 'Bill Pro Max' });
    expect(logo).toHaveAttribute('href', '/');
    await user.click(logo);
    expect(logo.querySelector('svg')).toHaveClass('once');
  });

  it('contains absolutely positioned content inside the scroll area', async () => {
    // Visually hidden spans (position: absolute) inside main must not take the body as their
    // offset parent, or they sit below the page and add a second scrollbar.
    const css = await readCss('src/components/Layout.module.css');
    expect(css).toMatch(/\.content\s*\{[^}]*position:\s*relative/);
    // and the shell itself, so nothing escapes to the body even outside main
    expect(css).toMatch(/\.layout\s*\{[^}]*position:\s*relative/);
  });

  it('lets the page scroll behind the frosted header, and starts it below', async () => {
    const css = await readCss('src/components/Layout.module.css');
    expect(css).toMatch(
      /\.mainContainer\s*\{[^}]*margin-top:\s*calc\(-1 \* var\(--header-space\)\)/
    );
    expect(css).toMatch(
      /\.mainContainer > :not\(\.content\)\s*\{\s*margin-top:\s*var\(--header-space\)/
    );
    // The assistant panel must not be full height plus that margin (its input would be cut off)
    expect(css).toMatch(/:not\(\.content, \.sidebar\)\s*\{\s*height:\s*auto/);
    // Every padding of the scroll area (desktop and phone) leaves room for the header
    const paddings = [
      ...css.matchAll(
        / \.?content\s*\{[^}]*?padding:([^;]+);|\n\s*\.content\s*\{[^}]*?padding:([^;]+);/g
      ),
    ];
    expect(paddings).toHaveLength(2);
    for (const [, a, b] of paddings) expect(a ?? b).toContain('var(--header-space)');
    for (const file of ['Layout', 'shell/PhoneTopBar']) {
      expect(await readCss(`src/components/${file}.module.css`)).toContain(
        'backdrop-filter: var(--glass-blur)'
      );
    }
  });

  it('groups navigation under Yard, Paperwork and Business', async () => {
    setup();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    for (const label of ['Yard', 'Paperwork', 'Business']) {
      expect(await within(nav).findByText(label)).toBeInTheDocument();
    }
    const names = within(nav)
      .getAllByRole('link')
      .map(link => link.textContent);
    expect(names).toEqual([
      'Dashboard',
      'Inventory',
      'Parties',
      'Agreements',
      'Challans',
      'Bills',
      'Notes',
      'Transactions',
      'Purchases',
      'Reports',
      'Team',
      'Attendance',
      'Year close',
      'Learn',
    ]);
    expect(within(nav).getByRole('link', { name: 'Reports' })).toHaveAttribute('href', '/reports');
    expect(within(nav).getByRole('link', { name: 'Bills' })).toHaveAttribute('href', '/bills');
    expect(within(nav).getByRole('link', { name: 'Notes' })).toHaveAttribute('href', '/bill-notes');
    expect(within(nav).getByRole('link', { name: 'Year close' })).toHaveAttribute(
      'href',
      '/year-close'
    );
  });

  it('shows sidebar count badges with accessible names', async () => {
    setup({ counts: { inventory: 142, draftChallans: 3, overdueBills: 7, draftNotes: 2 } });
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(await within(nav).findByRole('link', { name: 'Inventory, 142' })).toBeInTheDocument();
    const challans = within(nav).getByRole('link', { name: 'Challans, 3 draft challans' });
    const draftPill = challans.querySelector('[aria-hidden="true"]:not(svg)') as HTMLElement;
    expect([...draftPill.children].map(c => c.textContent)).toEqual(['3', 'draft']);
    const bills = within(nav).getByRole('link', { name: 'Bills, 7 overdue bills' });
    const pill = bills.querySelector('[aria-hidden="true"]:not(svg)');
    expect([...(pill?.children ?? [])].map(c => c.textContent)).toEqual(['7', 'overdue']);
    expect(pill).toHaveClass('danger');
    const notes = within(nav).getByRole('link', { name: 'Notes, 2 draft notes' });
    const notesPill = notes.querySelector('[aria-hidden="true"]:not(svg)') as HTMLElement;
    expect([...notesPill.children].map(c => c.textContent)).toEqual(['2', 'draft']);
  });

  it('polls nav counts every 5 minutes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let overdue = 1;
      setup();
      server.use(
        http.get(apiUrl('/businesses/:businessId/dashboard/nav-counts'), () =>
          ok({ overdueBills: overdue })
        )
      );
      const nav = screen.getByRole('navigation', { name: 'Main' });
      await within(nav).findByRole('link', { name: 'Bills, 1 overdue bills' });

      overdue = 4;
      await vi.advanceTimersByTimeAsync(5 * 60_000);

      expect(
        await within(nav).findByRole('link', { name: 'Bills, 4 overdue bills' })
      ).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('omits badges for missing keys and zero counts', async () => {
    setup({ counts: { inventory: 0, draftChallans: 3 } });
    const nav = screen.getByRole('navigation', { name: 'Main' });
    await within(nav).findByRole('link', { name: 'Challans, 3 draft challans' });
    expect(within(nav).getByRole('link', { name: 'Bills' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Inventory' })).toBeInTheDocument();
  });

  it('marks the current route active', async () => {
    setup();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(await within(nav).findByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(within(nav).getByRole('link', { name: 'Bills' })).not.toHaveAttribute('aria-current');
  });

  it('opens the business menu with Settings and other businesses', async () => {
    const { user, store } = setup();
    await user.click(await screen.findByRole('button', { name: 'Sharma Scaffolding' }));

    const menu = screen.getByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/business'
    );
    expect(within(menu).getByText('Switch business')).toBeInTheDocument();

    await user.click(within(menu).getByRole('menuitem', { name: 'Gupta Rentals' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(store.getState().auth.currentBusinessId).toBe('biz-2');
  });

  it('shows only Settings in the business menu with a single business', async () => {
    const { user } = setup({ businesses: [makeBusiness('biz-1', 'Sharma Scaffolding')] });
    await user.click(await screen.findByRole('button', { name: 'Sharma Scaffolding' }));

    const menu = screen.getByRole('menu');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map(i => i.textContent)
    ).toEqual(['Settings']);
    expect(within(menu).queryByText('Switch business')).not.toBeInTheDocument();
  });

  it('navigates to business settings from the business menu', async () => {
    const { user } = setup();
    await user.click(await screen.findByRole('button', { name: 'Sharma Scaffolding' }));
    await user.click(screen.getByRole('menuitem', { name: 'Settings' }));
    expect(await screen.findByText('business settings')).toBeInTheDocument();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('opens and closes the assistant from the Assistant button', async () => {
    const { user } = setup();
    const ask = await screen.findByRole('button', { name: 'Assistant' });
    expect(ask).toHaveClass('ai');
    expect(ask).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('complementary', { name: 'AI assistant' })).not.toBeInTheDocument();

    await user.click(ask);
    expect(ask).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('complementary', { name: 'AI assistant' })).toBeInTheDocument();

    await user.click(ask);
    expect(ask).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('complementary', { name: 'AI assistant' })).not.toBeInTheDocument();
  });

  it('closes the assistant from its own close button', async () => {
    const { user } = setup();
    const ask = await screen.findByRole('button', { name: 'Assistant' });
    await user.click(ask);
    await user.click(screen.getByRole('button', { name: 'Close assistant' }));
    expect(ask).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('complementary', { name: 'AI assistant' })).not.toBeInTheDocument();
  });

  it('opens the profile menu and logs out', async () => {
    const { user, store } = setup();
    await user.click(screen.getByRole('button', { name: 'Account' }));

    const menu = screen.getByRole('menu');
    expect(within(menu).getByText('sid@example.com')).toBeInTheDocument();
    await user.click(within(menu).getByRole('menuitem', { name: 'Log out' }));

    await vi.waitFor(() => expect(store.getState().auth.isAuthenticated).toBe(false));
    expect(store.getState().auth.token).toBeNull();
  });

  it('picks the theme from the profile menu', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Account' }));
    const menu = screen.getByRole('menu');
    expect(within(menu).getByText('Theme')).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Same as device' })).toHaveAttribute(
      'aria-current',
      'true'
    );
    await user.click(within(menu).getByRole('menuitem', { name: 'Light' }));
    expect(localStorage.getItem('bpm-theme')).toBe('light');

    await user.click(screen.getByRole('button', { name: 'Account' }));
    expect(
      within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Light' })
    ).toHaveAttribute('aria-current', 'true');
  });

  it('toggles the mobile drawer with the menu button', async () => {
    const { user } = setup();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(nav.className).not.toMatch(/sidebarOpen/);

    await user.click(screen.getByRole('button', { name: 'Toggle navigation' }));
    expect(nav.className).toMatch(/sidebarOpen/);

    await user.click(within(nav).getByRole('link', { name: 'Bills' }));
    expect(await screen.findByText('bills')).toBeInTheDocument();
    expect(nav.className).not.toMatch(/sidebarOpen/);
  });

  it('closes the mobile drawer when the overlay is clicked', async () => {
    const { user, container } = setup();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(container.querySelector('.sidebarOverlay')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Toggle navigation' }));
    const overlay = container.querySelector('.sidebarOverlay');
    expect(overlay).not.toBeNull();

    await user.click(overlay!);
    expect(nav.className).not.toMatch(/sidebarOpen/);
    expect(container.querySelector('.sidebarOverlay')).toBeNull();
  });

  it('marks the active nav icon with the accent class', async () => {
    setup();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const active = await within(nav).findByRole('link', { name: 'Dashboard' });
    expect(active.querySelector('svg')).toHaveClass('navIconActive');
    expect(within(nav).getByRole('link', { name: 'Bills' }).querySelector('svg')).not.toHaveClass(
      'navIconActive'
    );
  });
});

describe('Layout install app', () => {
  it('shows Install app in account menu when installable', async () => {
    const install = vi.fn(async () => {});
    vi.mocked(useInstallPrompt).mockReturnValue({ mode: 'prompt', install });
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Account' }));
    await user.click(
      within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Install app' })
    );
    expect(install).toHaveBeenCalledTimes(1);
  });

  it('hides Install app when mode is none', async () => {
    vi.mocked(useInstallPrompt).mockReturnValue({ mode: 'none', install: vi.fn() });
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Account' }));
    expect(
      within(screen.getByRole('menu')).queryByRole('menuitem', { name: 'Install app' })
    ).toBeNull();
  });

  it('opens iPhone sheet', async () => {
    vi.mocked(useInstallPrompt).mockReturnValue({ mode: 'ios', install: vi.fn() });
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Account' }));
    await user.click(
      within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Install app' })
    );
    expect(screen.getByRole('dialog', { name: 'Install BillProMax' })).toHaveTextContent(
      'Tap the Share button, then "Add to Home Screen".'
    );
  });
});
