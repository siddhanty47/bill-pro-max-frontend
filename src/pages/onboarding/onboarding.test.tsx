import { useEffect, useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { renderWithProviders, signedIn } from '../../test/render';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import type { RootState } from '../../store';
import type { Business, Setup, User } from '../../types';
import { ItemsStep } from './ItemsStep';
import { JoinPage } from './JoinPage';
import { RequireBusiness } from './RequireBusiness';
import { TeamWelcomePage } from './TeamWelcomePage';
import { WelcomePage } from './WelcomePage';

const settings = {
  billingCycle: 'weekly',
  currency: 'INR',
  defaultTaxRate: 12,
  defaultSgstRate: 6,
  defaultCgstRate: 6,
  defaultIgstRate: 12,
  defaultPaymentDueDays: 30,
  billTerms: 'Printed on bills of the first business',
} as unknown as Business['settings'];
const first = { _id: 'biz-1', name: 'Patel Scaffold', settings } as Business;
const item = (name: string) => ({ code: name, name, category: 'Steel', unit: 'pcs' });
const groups = [
  {
    id: 'cuplock',
    name: 'Cuplock',
    description: 'Standards, ledgers',
    itemCount: 1,
    items: [item('Cuplock Standard 3 m')],
  },
  {
    id: 'props',
    name: 'Props',
    description: 'Adjustable',
    itemCount: 2,
    items: [item('Prop 2x2'), item('Prop 3x3')],
  },
];

function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{pathname + search}</div>;
}
const where = () => screen.getByTestId('where').textContent;

function withUser(currentBusinessId: string): Partial<RootState> {
  const state = signedIn(currentBusinessId);
  const user = { name: 'Asha Patel', firstName: 'Asha', email: 'asha@example.com' } as User;
  return { auth: { ...state.auth!, user } };
}

/** The app's own routes around these pages; `list` is what the server has */
function open(route: string, list: Business[] = [], current = list[0]?._id ?? '') {
  const added: Record<string, unknown>[] = [];
  server.use(
    http.get(apiUrl('/businesses'), () => ok(list)),
    http.get(apiUrl('/presets/starter'), () => ok(groups)),
    http.post(apiUrl('/businesses/:id/inventory/starter-items'), async ({ request }) => {
      added.push((await request.json()) as Record<string, unknown>);
      return ok({ imported: 12, skipped: 0, total: 12, importedItems: [], skippedItems: [] });
    })
  );
  const app = (page: React.ReactElement) => <RequireBusiness>{page}</RequireBusiness>;
  const utils = renderWithProviders(
    <>
      <Where />
      <Routes>
        <Route path="/welcome" element={<WelcomePage />} />
        <Route path="/welcome/join" element={<JoinPage />} />
        <Route path="/welcome/team" element={<TeamWelcomePage />} />
        <Route path="/setup" element={<p>Setup page</p>} />
        <Route path="/setup/items" element={<ItemsStep />} />
        <Route path="/profile" element={app(<p>Profile page</p>)} />
        <Route path="*" element={app(<p>Home page</p>)} />
      </Routes>
    </>,
    { preloadedState: withUser(current), route }
  );
  return { ...utils, added };
}

afterEach(() => vi.restoreAllMocks());

/** The sign-in page's own move to Home, landing right after RequireBusiness's move away from it */
function LateMoveHome() {
  const navigate = useNavigate();
  const { isLoading } = useCurrentBusiness();
  const moved = useRef(false);
  useEffect(() => {
    if (isLoading || moved.current) return;
    moved.current = true;
    navigate('/', { replace: true });
  }, [isLoading, navigate]);
  return null;
}

describe('First time without a business', () => {
  it('still reaches the welcome when the sign-in page moves to Home at the same moment', async () => {
    server.use(http.get(apiUrl('/businesses'), () => ok([])));
    renderWithProviders(
      <>
        <Routes>
          <Route path="/welcome" element={<p>Welcome page</p>} />
          <Route path="/" element={<RequireBusiness>Home page</RequireBusiness>} />
        </Routes>
        <LateMoveHome />
      </>,
      { preloadedState: withUser(''), route: '/' }
    );
    expect(await screen.findByText('Welcome page')).toBeInTheDocument();
  });

  it('an owner goes from Home to the setup', async () => {
    const { user } = open('/');
    expect(await screen.findByRole('heading', { name: 'Welcome, Asha' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /I own or run the business/ }));
    expect(screen.getByText('Setup page')).toBeInTheDocument();
  });

  it('ready lists without a business start over', async () => {
    open('/setup/items');
    await waitFor(() => expect(where()).toBe('/welcome'));
  });

  it('lets someone whose only business was deleted restore it', async () => {
    server.use(http.get(apiUrl('/businesses/deleted'), () => ok([{ _id: 'gone' }])));
    const { user } = open('/');
    await user.click(await screen.findByRole('link', { name: 'Restore it' }));
    expect(await screen.findByText('Profile page')).toBeInTheDocument();
  });

  it('does not start setup when the businesses cannot load', async () => {
    const utils = open('/nowhere');
    utils.unmount();
    server.use(
      http.get(apiUrl('/businesses'), () => HttpResponse.json({ success: false }, { status: 500 }))
    );
    renderWithProviders(
      <RequireBusiness>
        <p>App with its own error</p>
      </RequireBusiness>,
      { preloadedState: signedIn('') }
    );
    expect(await screen.findByText('App with its own error')).toBeInTheDocument();
  });
});

describe('Ready lists from Home', () => {
  it('shows what is in a list, adds the chosen ones and goes Home', async () => {
    const { user, added } = open('/setup/items', [first]);
    expect(await screen.findByText('Cuplock Standard 3 m')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save items' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Add these 1 item' }));
    await user.click(screen.getByRole('button', { name: /Props/ }));
    await user.click(screen.getByRole('button', { name: 'Add these 2 items' }));
    await user.click(screen.getByRole('button', { name: 'Save 3 items' }));
    expect(await screen.findByText('Home page')).toBeInTheDocument();
    expect(added).toEqual([{ groups: ['cuplock', 'props'] }]);
  });

  it('a list can be taken out again, and an error stays on the page', async () => {
    const { user, added } = open('/setup/items', [first]);
    await user.click(await screen.findByRole('button', { name: 'Add these 1 item' }));
    await user.click(screen.getByRole('button', { name: 'Take it out' }));
    expect(screen.getByRole('button', { name: 'Save items' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Add these 1 item' }));
    server.use(
      http.post(apiUrl('/businesses/:id/inventory/starter-items'), () =>
        HttpResponse.json({ success: false, message: 'Nope' }, { status: 400 })
      )
    );
    await user.click(screen.getByRole('button', { name: 'Save 1 item' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nope');
    expect(added).toEqual([]);
  });
});

describe('Joining a business', () => {
  it('gives a message for the owner and checks again', async () => {
    const { user } = open('/welcome');
    await user.click(await screen.findByRole('button', { name: /I do accounts/ }));
    const ask = await screen.findByRole('link', { name: 'Ask on WhatsApp' });
    const text = decodeURIComponent(ask.getAttribute('href')!);
    expect(text).toContain('asha@example.com');
    expect(text).toContain('as an accountant');
    await user.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText('No invitation yet')).toBeInTheDocument();

    server.use(
      http.get(apiUrl('/invitations/mine'), () =>
        ok([{ businessName: 'Gupta Rentals', inviterName: 'Ravi', role: 'accountant' }])
      )
    );
    await user.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText('You have an invitation')).toBeInTheDocument();
    expect(screen.getByText(/Ravi invited you to/)).toBeInTheDocument();
  });

  it('opens the app when a business is there by now', async () => {
    const { user } = open('/welcome/join');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Check again' })).toBeEnabled());
    server.use(http.get(apiUrl('/businesses'), () => ok([first])));
    await user.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText('Home page')).toBeInTheDocument();
  });

  it('welcomes a new member once, and saves the name and phone', async () => {
    let setup: Setup = { steps: [], hidden: false, welcome: { role: 'staff', invitedBy: 'Ravi' } };
    const profile: unknown[] = [];
    server.use(
      http.get(apiUrl('/businesses/biz-1/setup'), () => ok(setup)),
      http.patch(apiUrl('/businesses/biz-1/setup'), async ({ request }) => {
        expect(await request.json()).toEqual({ welcomed: true });
        setup = { steps: [], hidden: false };
        return ok(setup);
      }),
      http.patch(apiUrl('/auth/profile'), async ({ request }) => {
        profile.push(await request.json());
        return ok({ name: 'Asha Patel' });
      })
    );
    const { user } = open('/', [first]);
    expect(
      await screen.findByRole('heading', { name: 'You are now in Patel Scaffold' })
    ).toBeInTheDocument();
    expect(screen.getByText('Make delivery and return challans')).toBeInTheDocument();
    await user.clear(screen.getByLabelText(/Your name/));
    await user.click(screen.getByRole('button', { name: 'Start' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Type your name');
    await user.type(screen.getByLabelText(/Your name/), 'Asha Patel');
    await user.type(screen.getByLabelText(/Your phone/), '9876543210');
    await user.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByText('Home page')).toBeInTheDocument();
    expect(profile).toEqual([{ phone: '9876543210' }]);
  });
});
