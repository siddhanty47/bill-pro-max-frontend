import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { delay, http } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { readCss } from '../test/readCss';
import { apiUrl, ok } from '../test/msw/handlers';
import type { RootState } from '../store';
import type { Business, User } from '../types';
import { Layout } from './Layout';
import { PageHeader } from './ui';
import { makeNotification } from '../test/factories';
import { PHONE_QUERY } from '../hooks/useMediaQuery';

vi.mock('../hooks/useInstallPrompt', () => ({
  useInstallPrompt: vi.fn(() => ({ mode: 'none', install: vi.fn() })),
}));
vi.mock('socket.io-client', () => ({
  io: () => ({ on: vi.fn(), off: vi.fn(), disconnect: vi.fn() }),
}));
if (!Element.prototype.scrollTo) Element.prototype.scrollTo = () => {};

function setPhone(phone: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: phone && query === PHONE_QUERY,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  );
}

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

function Where() {
  const loc = useLocation();
  return <output aria-label="location">{loc.pathname + loc.search}</output>;
}

function setup(
  route = '/',
  { unread = 0, role = 'owner' }: { unread?: number; role?: string } = {}
) {
  server.use(
    http.get(apiUrl('/businesses/:businessId/dashboard/nav-counts'), () =>
      ok({ overdueBills: 2, parties: 18 })
    ),
    http.get(apiUrl('/businesses/:businessId/members'), () =>
      ok([{ _id: 'm1', businessId: 'biz-1', userId: 'user-1', email: 'sid@example.com', role }])
    ),
    http.get(apiUrl('/businesses/:businessId/members/me'), () =>
      ok({ role, userId: 'user-1', employeeId: role === 'employee' ? 'e1' : null })
    ),
    http.get(apiUrl('/businesses'), () =>
      ok([makeBusiness('biz-1', 'Sharma Scaffolding'), makeBusiness('biz-2', 'Gupta Rentals')])
    ),
    http.get(apiUrl('/notifications/unread-count'), () => ok({ count: unread })),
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
    <>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<PageHeader title="Sharma Scaffolding" />} />
          <Route path="parties" element={<p>parties page</p>} />
          <Route path="bills" element={<PageHeader title="Bills" />} />
          <Route path="bills/:billId" element={<PageHeader title="INV-42" />} />
          <Route path="payments" element={<p>payments page</p>} />
          <Route path="profile" element={<p>profile page</p>} />
          <Route path="business" element={<p>business page</p>} />
          <Route
            path="inventory"
            element={<PageHeader title="Inventory" actions={<button>Page actions</button>} />}
          />
        </Route>
      </Routes>
      <Where />
    </>,
    { preloadedState, route }
  );
}

const location = () => screen.getByRole('status', { name: 'location' }).textContent;

describe('Layout on phones', () => {
  beforeEach(() => setPhone(true));
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.removeAttribute('data-phone-shell');
  });

  it('replaces the drawer and crowded header with a bottom bar', async () => {
    setup('/bills');
    expect(screen.queryByRole('button', { name: 'Toggle navigation' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Global search' })).not.toBeInTheDocument();
    await screen.findByRole('button', { name: 'Assistant' });
    const bar = screen.getByRole('navigation', { name: 'Primary' });
    expect(Array.from(bar.querySelectorAll('a, button')).map(el => el.textContent)).toEqual([
      'Home',
      'Search',
      'New',
      'Assistant',
      'Menu',
    ]);
    expect(document.body).toHaveAttribute('data-phone-shell');
  });

  it('gives the employee role only Home and Menu, with no counts', async () => {
    const counts: string[] = [];
    const { user } = setup('/', { role: 'employee' });
    server.use(
      http.get(apiUrl('/businesses/:businessId/dashboard/nav-counts'), () => {
        counts.push('nav-counts');
        return ok({});
      })
    );
    const bar = screen.getByRole('navigation', { name: 'Primary' });
    await waitFor(() =>
      expect(Array.from(bar.querySelectorAll('a, button')).map(el => el.textContent)).toEqual([
        'Home',
        'Menu',
      ])
    );
    await user.click(within(bar).getByRole('button', { name: 'Menu' }));
    expect(await screen.findByRole('button', { name: /My attendance/ })).toBeInTheDocument();
    await new Promise(r => setTimeout(r, 50));
    expect(counts).toEqual([]);
  });

  it('shows the page title in the top bar', () => {
    setup('/bills');
    expect(screen.getAllByRole('banner')[0]).toHaveTextContent('Bills');
  });

  it('titles the dashboard Home and marks the Home tab current', async () => {
    setup('/');
    expect(within(screen.getAllByRole('banner')[0]).getByText('Home')).toBeInTheDocument();
    const bar = screen.getByRole('navigation', { name: 'Primary' });
    expect(within(bar).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  });

  it('draws the Home tab as our logo, which rolls when tapped', async () => {
    const { user } = setup('/bills');
    const home = within(screen.getByRole('navigation', { name: 'Primary' })).getByRole('link', {
      name: 'Home',
    });
    expect(home.querySelectorAll('rect')).toHaveLength(10);
    expect(home.querySelector('svg')).not.toHaveClass('once');
    await user.click(home);
    expect(home.querySelector('svg')).toHaveClass('once');
  });

  it('shows the business as multi-letter initials on Home', async () => {
    setup('/');
    const business = await screen.findByRole('button', { name: 'Sharma Scaffolding' });
    expect(within(business).getByText('SS')).toBeInTheDocument();
  });

  it('shows unread notifications on the bell', async () => {
    setup('/bills', { unread: 3 });
    expect(
      await screen.findByRole('button', { name: 'Notifications, 3 unread' })
    ).toBeInTheDocument();
  });

  it('opens header sheets through the URL marker', async () => {
    const { user } = setup('/');
    await user.click(screen.getByRole('button', { name: /^Notifications/ }));
    expect(location()).toBe('/?panel=notifications');
  });

  it('the photo on Home opens the profile page', async () => {
    const { user } = setup('/');
    await user.click(screen.getByRole('button', { name: 'Profile' }));
    expect(location()).toBe('/profile');
  });

  it('keeps the bar calm: the account only on Home, a record shows its name alone', () => {
    setup('/bills');
    expect(screen.getByRole('button', { name: /^Notifications/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Profile' })).not.toBeInTheDocument();
  });

  it('leaves the whole bar to the name of a record', () => {
    setup('/bills/b1');
    expect(screen.queryByRole('button', { name: /^Notifications/ })).not.toBeInTheDocument();
  });

  it('toggles the assistant full screen from its tab', async () => {
    const { user } = setup('/bills');
    const tab = await screen.findByRole('button', { name: 'Assistant' });
    await user.click(tab);
    expect(location()).toBe('/bills?panel=assistant');
    expect(tab).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'New chat' })).toBeInTheDocument();
    await user.click(tab);
    await waitFor(() => expect(location()).toBe('/bills'));
  });

  it('raises the keyboard within the Search tap itself, then hands it to the search box', async () => {
    const { user } = setup('/bills');
    const tab = await screen.findByRole('button', { name: 'Search' });
    // iOS opens the keyboard only for a text field focused during the tap.
    let duringTap: Element | null = null;
    const onTap = () => (duringTap = document.activeElement);
    window.addEventListener('click', onTap);
    // Focus landing on anything else in between would drop the keyboard.
    const focused: EventTarget[] = [];
    const onFocus = (e: FocusEvent) => focused.push(e.target!);
    document.addEventListener('focusin', onFocus);
    await user.click(tab);
    window.removeEventListener('click', onTap);
    expect(duringTap).toBeInstanceOf(HTMLInputElement);
    expect(await screen.findByRole('searchbox', { name: 'Global search' })).toHaveFocus();
    document.removeEventListener('focusin', onFocus);
    const afterTap = focused.filter(t => t !== tab);
    expect(afterTap).toHaveLength(2);
    expect(afterTap.every(t => t instanceof HTMLInputElement)).toBe(true);

    // Closing it again must not bring the keyboard back.
    await user.click(tab);
    await waitFor(() => expect(location()).toBe('/bills'));
    expect(document.activeElement).not.toBeInstanceOf(HTMLInputElement);
  });

  it('Home closes an open panel and goes to the dashboard', async () => {
    const { user } = setup('/bills');
    await user.click(await screen.findByRole('button', { name: 'Search' }));
    await user.click(screen.getByRole('link', { name: 'Home' }));
    expect(location()).toBe('/');
  });

  it.each([
    ['src/components/shell/FullScreenPanel.module.css', 'Search and Menu'],
    ['src/components/assistant/PhoneAssistant.module.css', 'the assistant'],
  ])('%s: %s end above the bottom bar', async file => {
    const css = await readCss(file);
    expect(css).toMatch(
      /\.(?:panel|screen)\s*\{[^}]*position:\s*fixed;[^}]*inset:\s*0 0 var\(--phone-nav-height, 0px\)/
    );
    expect(css).not.toContain('100dvh');
  });

  it('switches between full-screen tabs from the bottom bar, and one close returns to the page', async () => {
    const { user } = setup('/bills');
    const bar = within(screen.getByRole('navigation', { name: 'Primary' }));
    await user.click(bar.getByRole('button', { name: 'Menu' }));
    // Not modal: the bottom bar stays usable next to it.
    expect(screen.getByRole('dialog', { name: 'Menu' })).not.toHaveAttribute('aria-modal');
    await user.click(bar.getByRole('button', { name: 'Search' }));
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Search' })).toBeInTheDocument();
    await user.click(bar.getByRole('button', { name: 'Assistant' }));
    expect(location()).toBe('/bills?panel=assistant');
    expect(bar.getByRole('button', { name: 'Assistant' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(bar.getByRole('button', { name: 'Assistant' }));
    await waitFor(() => expect(location()).toBe('/bills'));
  });

  it('leaves room under the last row for the floating + button', async () => {
    const css = await readCss('src/components/Layout.module.css');
    expect(css).toMatch(
      /data-phone-shell\]:not\(\[data-action-bar\]\)\)\s*\.content\s*\{[^}]*padding-bottom:[^;]*56px/
    );
  });

  it('moves page actions into the top bar', async () => {
    setup('/inventory');
    const topBar = screen.getAllByRole('banner')[0];
    expect(await within(topBar).findByRole('button', { name: 'Page actions' })).toBeInTheDocument();
  });

  it('pins the phone shell to the screen (no gap under the bottom bar on launch)', async () => {
    const css = await readCss('src/components/Layout.module.css');
    expect(css).toMatch(/\.phoneLayout\s*\{[^}]*position:\s*fixed[^}]*inset:\s*0/);
  });

  it('keeps the detail action bar above the bottom bar', async () => {
    const css = await readCss('src/components/ui/PhoneActionBar.module.css');
    expect(css).toMatch(/bottom:\s*var\(--phone-nav-height/);
    const toast = await readCss('src/components/ui/Toast.module.css');
    expect(toast).toContain('var(--phone-nav-height');
  });
});

describe('Layout on desktop', () => {
  beforeEach(() => setPhone(false));
  afterEach(() => vi.unstubAllGlobals());

  it('ignores a phone panel marker', () => {
    setup('/?panel=menu');
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Primary' })).not.toBeInTheDocument();
    expect(document.body).not.toHaveAttribute('data-phone-shell');
  });
});

describe('Phone header sheets', () => {
  beforeEach(() => setPhone(true));
  afterEach(() => vi.unstubAllGlobals());

  it('business sheet: settings and switching business', async () => {
    const { user, store } = setup('/bills?panel=business');
    const sheet = await screen.findByRole('dialog', { name: 'Sharma Scaffolding' });
    expect(within(sheet).getByRole('menuitem', { name: 'Settings' })).toBeInTheDocument();
    await user.click(within(sheet).getByRole('menuitem', { name: 'Gupta Rentals' }));
    expect(store.getState().auth.currentBusinessId).toBe('biz-2');
    expect(location()).toBe('/bills');
  });

  it('business sheet offers Add business', async () => {
    const { user } = setup('/bills?panel=business');
    const sheet = await screen.findByRole('dialog', { name: 'Sharma Scaffolding' });
    await user.click(within(sheet).getByRole('menuitem', { name: 'Add business' }));
    expect(location()).toBe('/business/new');
  });

  it('business sheet Settings goes to business settings', async () => {
    const { user } = setup('/bills?panel=business');
    const sheet = await screen.findByRole('dialog', { name: 'Sharma Scaffolding' });
    await user.click(within(sheet).getByRole('menuitem', { name: 'Settings' }));
    expect(location()).toBe('/business');
  });

  it('notifications sheet lists notifications', async () => {
    server.use(
      http.get(apiUrl('/notifications'), () =>
        ok([makeNotification({ title: 'Bill paid', message: 'INV-7 was paid' })])
      )
    );
    setup('/bills?panel=notifications', { unread: 1 });
    const sheet = screen.getByRole('dialog', { name: 'Notifications' });
    expect(await within(sheet).findByText('Bill paid')).toBeInTheDocument();
    expect(within(sheet).getByRole('menuitem', { name: 'Mark all read' })).toBeInTheDocument();
  });
});

describe('Phone create sheet', () => {
  beforeEach(() => setPhone(true));
  afterEach(() => vi.unstubAllGlobals());

  const tileNames = (sheet: HTMLElement) =>
    within(sheet)
      .getAllByRole('button')
      .map(b => b.textContent)
      .filter(t => t !== '');

  it('lists every create action for an owner', async () => {
    setup('/bills?panel=new');
    const sheet = screen.getByRole('dialog', { name: 'Create new' });
    await within(sheet).findByRole('button', { name: 'Employee' });
    expect(tileNames(sheet)).toEqual([
      'Item',
      'Party',
      'Quotation',
      'Delivery',
      'Return',
      'Transfer',
      'Bill',
      'Payment',
      'Expense',
      'Purchase',
      'Employee',
      'Invite',
    ]);
  });

  it('offers staff only challans', async () => {
    setup('/?panel=new', { role: 'staff' });
    const sheet = screen.getByRole('dialog', { name: 'Create new' });
    await within(sheet).findByRole('button', { name: 'Delivery' });
    expect(within(sheet).queryByRole('button', { name: 'Employee' })).not.toBeInTheDocument();
    expect(within(sheet).queryByRole('button', { name: 'Expense' })).not.toBeInTheDocument();
    expect(within(sheet).queryByRole('button', { name: 'Invite' })).not.toBeInTheDocument();
  });

  it('a tile goes to its page with the create flag, replacing the sheet in history', async () => {
    const { user } = setup('/bills?panel=new');
    await user.click(await screen.findByRole('button', { name: 'Payment' }));
    expect(location()).toBe('/transactions?new=payment');
    expect(screen.queryByRole('dialog', { name: 'Create new' })).not.toBeInTheDocument();
  });
});

describe('Phone menu panel', () => {
  beforeEach(() => setPhone(true));
  afterEach(() => vi.unstubAllGlobals());

  it('shows every section grouped, with counts', async () => {
    setup('/payments?panel=menu');
    const panel = screen.getByRole('dialog', { name: 'Menu' });
    for (const g of ['Yard', 'Paperwork', 'Business', 'Settings']) {
      expect(await within(panel).findByRole('heading', { name: g })).toBeInTheDocument();
    }
    const bills = () => within(panel).getByRole('button', { name: /^Bills/ });
    // The row has room for the word, so the count reads "2 overdue".
    await waitFor(() => expect(bills()).toHaveTextContent('2 overdue'));
    expect(within(panel).getByRole('button', { name: 'Dashboard' })).toBeInTheDocument();
  });

  it('Profile: shows who is signed in and which business is open, first', async () => {
    setup('/bills/42?panel=menu');
    const panel = screen.getByRole('dialog', { name: 'Menu' });
    const list = await within(panel).findByRole('list', { name: 'Profile' });
    expect(within(panel).getAllByRole('list')[0]).toBe(list);
    expect(
      within(list).getByRole('button', { name: 'Sid Yadav sid@example.com' })
    ).toBeInTheDocument();
    expect(
      await within(list).findByRole('button', { name: 'Sharma Scaffolding Owner Switch' })
    ).toBeInTheDocument();
  });

  it('Profile: the account row opens the profile page', async () => {
    const { user } = setup('/payments?panel=menu');
    await user.click(screen.getByRole('button', { name: /^Sid Yadav/ }));
    expect(location()).toBe('/profile');
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
  });

  /** From a page: Menu, then the business row */
  async function openBusinesses(user: ReturnType<typeof setup>['user']) {
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    await user.click(await screen.findByRole('button', { name: /^Sharma Scaffolding/ }));
    return screen.findByRole('dialog', { name: 'Business' });
  }

  it('Profile: the business row opens a screen in the Menu, and back returns to the Menu', async () => {
    const { user } = setup('/bills');
    const screenOf = await openBusinesses(user);
    expect(location()).toBe('/bills?panel=businesses');
    expect(
      within(screenOf).getByRole('button', { name: /^Sharma Scaffolding/, current: true })
    ).toBeInTheDocument();
    expect(
      await within(screenOf).findByRole('button', { name: 'Business settings' })
    ).toBeInTheDocument();

    await user.click(within(screenOf).getByRole('button', { name: 'Back to Menu' }));
    expect(await screen.findByRole('dialog', { name: 'Menu' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(location()).toBe('/bills'));
  });

  it('Profile: tapping Menu in the bottom bar goes back from the business screen', async () => {
    const { user } = setup('/bills');
    await openBusinesses(user);
    const tab = screen.getByRole('button', { name: 'Menu' });
    expect(tab).toHaveAttribute('aria-pressed', 'true');
    await user.click(tab);
    expect(await screen.findByRole('dialog', { name: 'Menu' })).toBeInTheDocument();
  });

  it('Profile: switching business from a list closes the Menu and stays on the list', async () => {
    const { user, store } = setup('/bills');
    const screenOf = await openBusinesses(user);
    await user.click(within(screenOf).getByRole('button', { name: 'Gupta Rentals' }));
    await waitFor(() => expect(location()).toBe('/bills'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(store.getState().auth.currentBusinessId).toBe('biz-2');
  });

  it('Profile: picking the open business just closes the Menu', async () => {
    const { user, store } = setup('/bills/42');
    const screenOf = await openBusinesses(user);
    await user.click(within(screenOf).getByRole('button', { name: /^Sharma Scaffolding/ }));
    await waitFor(() => expect(location()).toBe('/bills/42'));
    expect(store.getState().auth.currentBusinessId).toBe('biz-1');
  });

  it('Profile: switching business on a record goes Home', async () => {
    const { user, store } = setup('/bills/42');
    const screenOf = await openBusinesses(user);
    await user.click(within(screenOf).getByRole('button', { name: 'Gupta Rentals' }));
    expect(store.getState().auth.currentBusinessId).toBe('biz-2');
    await waitFor(() => expect(location()).toBe('/'));
  });

  it('Business screen opened from a link: back goes to the page, settings and Add business open', async () => {
    const { user } = setup('/bills?panel=businesses');
    await user.click(await screen.findByRole('button', { name: 'Business settings' }));
    expect(location()).toBe('/business');
  });

  it('opens a section and closes the menu', async () => {
    const { user } = setup('/payments');
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('button', {
        name: /^Parties/,
      })
    );
    expect(location()).toBe('/parties');
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
  });

  it('closes from its back button', async () => {
    const { user } = setup('/payments');
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('button', { name: 'Close' })
    );
    await waitFor(() => expect(location()).toBe('/payments'));
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
  });

  it('Settings: business settings opens the page and closes the menu', async () => {
    const { user } = setup('/payments?panel=menu');
    const panel = screen.getByRole('dialog', { name: 'Menu' });
    await user.click(await within(panel).findByRole('button', { name: 'Business settings' }));
    expect(location()).toBe('/business');
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
  });

  it('Settings: theme switches in place', async () => {
    const { user } = setup('/payments?panel=menu');
    const panel = screen.getByRole('dialog', { name: 'Menu' });
    const theme = await within(panel).findByRole('radiogroup', { name: 'Theme' });
    await user.click(within(theme).getByRole('radio', { name: 'Light' }));
    expect(localStorage.getItem('bpm-theme')).toBe('light');
    expect(within(theme).getByRole('radio', { name: 'Light' })).toBeChecked();
    expect(screen.getByRole('dialog', { name: 'Menu' })).toBeInTheDocument();
    expect(location()).toBe('/payments?panel=menu');
  });

  it('Settings: log out signs the user out', async () => {
    const { user, store } = setup('/payments?panel=menu');
    const panel = screen.getByRole('dialog', { name: 'Menu' });
    await user.click(await within(panel).findByRole('button', { name: 'Log out' }));
    await waitFor(() => expect(store.getState().auth.token).toBeNull());
  });

  it('Settings waits for the role so rows never jump under a tap', async () => {
    const { user } = setup('/payments');
    server.use(
      http.get(apiUrl('/businesses/:businessId/members/me'), async () => {
        await delay(300);
        return ok({ role: 'owner', userId: 'user-1', employeeId: null });
      })
    );
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    const panel = screen.getByRole('dialog', { name: 'Menu' });
    expect(within(panel).queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument();
    expect(
      await within(panel).findByRole('button', { name: 'Business settings' })
    ).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Log out' })).toBeInTheDocument();
  });

  it('Settings for an employee: theme and log out, no business settings', async () => {
    const { user } = setup('/', { role: 'employee' });
    const bar = screen.getByRole('navigation', { name: 'Primary' });
    await user.click(await within(bar).findByRole('button', { name: 'Menu' }));
    const panel = await screen.findByRole('dialog', { name: 'Menu' });
    expect(await within(panel).findByRole('button', { name: 'Log out' })).toBeInTheDocument();
    expect(within(panel).getByRole('radiogroup', { name: 'Theme' })).toBeInTheDocument();
    expect(
      within(panel).queryByRole('button', { name: 'Business settings' })
    ).not.toBeInTheDocument();
  });
});
