import { useEffect, useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { renderWithProviders, signedIn } from '../../test/render';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import type { RootState } from '../../store';
import type { Business, Setup, User } from '../../types';
import { AddBusinessPage } from './AddBusinessPage';
import { BillingStep } from './BillingStep';
import { BusinessStep } from './BusinessStep';
import { ItemsStep } from './ItemsStep';
import { JoinPage } from './JoinPage';
import { PartiesStep } from './PartiesStep';
import { ReadyStep } from './ReadyStep';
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
const groups = [
  { id: 'cuplock', name: 'Cuplock', description: 'Standards, ledgers', itemCount: 12 },
  { id: 'props', name: 'Props', description: 'Adjustable', itemCount: 6 },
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
  const created: Record<string, unknown>[] = [];
  const patched: Record<string, unknown>[] = [];
  const added: Record<string, unknown>[] = [];
  server.use(
    http.get(apiUrl('/businesses'), () => ok(list)),
    http.post(apiUrl('/businesses'), async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      created.push(body);
      const business = { _id: `new-${created.length}`, settings, ...body } as unknown as Business;
      list = [...list, business];
      return ok(business);
    }),
    http.patch(apiUrl('/businesses/:id'), async ({ request }) => {
      patched.push((await request.json()) as Record<string, unknown>);
      return ok(list[0]);
    }),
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
        <Route path="/setup/business" element={<BusinessStep />} />
        <Route path="/setup/billing" element={<BillingStep />} />
        <Route path="/setup/items" element={<ItemsStep />} />
        <Route path="/setup/parties" element={<PartiesStep />} />
        <Route path="/setup/ready" element={<ReadyStep />} />
        <Route path="/business/new" element={app(<AddBusinessPage />)} />
        <Route path="/profile" element={app(<p>Profile page</p>)} />
        <Route path="*" element={app(<p>Home page</p>)} />
      </Routes>
    </>,
    { preloadedState: withUser(current), route }
  );
  return { ...utils, created, patched, added };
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

  it('goes from Home to the welcome, and through setup to a working Home', async () => {
    const { user, created, patched, added } = open('/');
    expect(await screen.findByRole('heading', { name: 'Welcome, Asha' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /I own or run the business/ }));

    await user.type(screen.getByLabelText(/GST number/), '27abcde1234f1z5');
    expect(screen.getByText('State: Maharashtra. PAN: ABCDE1234F.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Business name/), 'Patel Scaffold');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByRole('heading', { name: 'How do you bill?' })).toBeInTheDocument();
    expect(created).toEqual([{ name: 'Patel Scaffold', gst: '27ABCDE1234F1Z5', stateCode: '27' }]);
    await user.click(screen.getByRole('radio', { name: 'Yes, 18%' }));
    await user.click(screen.getByRole('radio', { name: '15 days' }));
    const bill = screen.getByRole('figure', { name: 'Sample bill' });
    expect(within(bill).getByText('CGST 9%')).toBeInTheDocument();
    expect(within(bill).getByText('Pay within 15 days')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    await user.click(await screen.findByRole('checkbox', { name: /Cuplock/ }));
    expect(patched[0]).toMatchObject({
      settings: { defaultTaxRate: 18, defaultSgstRate: 9, defaultPaymentDueDays: 15 },
    });
    await user.click(screen.getByRole('button', { name: 'Add 12 items' }));
    await user.click(await screen.findByRole('button', { name: /one by one/ }));
    expect(
      await screen.findByRole('heading', { name: 'Your business is ready' })
    ).toBeInTheDocument();
    expect(added).toEqual([{ groups: ['cuplock'] }]);
    await user.click(screen.getByRole('link', { name: 'Open Home' }));
    expect(await screen.findByText('Home page')).toBeInTheDocument();
  });

  it('skipping every step still ends on Home', async () => {
    const { user, patched, added } = open('/setup/billing', [first]);
    for (const title of [
      'How do you bill?',
      'What do you give on rent?',
      'Who do you give items to?',
    ]) {
      await screen.findByRole('heading', { name: title });
      await user.click(screen.getByRole('button', { name: 'Skip' }));
    }
    await user.click(await screen.findByRole('link', { name: 'Open Home' }));
    expect(await screen.findByText('Home page')).toBeInTheDocument();
    expect([...patched, ...added]).toEqual([]);
  });

  it('never makes a second business: going back or reloading continues with the first', async () => {
    const { created } = open('/setup/business', [first]);
    expect(await screen.findByRole('heading', { name: 'How do you bill?' })).toBeInTheDocument();
    expect(created).toEqual([]);
  });

  it('a double tap makes one business', async () => {
    const { user, created } = open('/setup/business');
    await user.type(await screen.findByLabelText(/Business name/), 'Patel');
    await user.dblClick(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(where()).toBe('/setup/billing'));
    expect(created).toHaveLength(1);
  });

  it('asks for a name and checks the GST number', async () => {
    const { user, created } = open('/setup/business');
    await user.type(await screen.findByLabelText(/GST number/), '27ABC');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Type the name of your business')).toBeInTheDocument();
    expect(screen.getByText(/Check the GST number/)).toBeInTheDocument();
    expect(created).toEqual([]);
  });

  it('shows the error when the business cannot be saved', async () => {
    const { user } = open('/setup/business');
    server.use(
      http.post(apiUrl('/businesses'), () =>
        HttpResponse.json({ success: false, message: 'Nope' }, { status: 400 })
      )
    );
    await user.type(await screen.findByLabelText(/Business name/), 'Patel');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nope');
    expect(where()).toBe('/setup/business');
  });

  it('a setup step without a business starts over, and Profile stays open', async () => {
    open('/setup/billing');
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

describe('Billing step', () => {
  it('takes another GST rate and refuses a wrong one', async () => {
    const { user, patched } = open('/setup/billing', [first]);
    const rate = await screen.findByLabelText('GST rate');
    expect(rate).toHaveValue(12);
    await user.clear(rate);
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Type a GST rate from 0 to 100');
    await user.type(rate, '5');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(patched).toHaveLength(1));
    expect(patched[0]).toMatchObject({
      settings: {
        defaultTaxRate: 5,
        defaultSgstRate: 2.5,
        defaultCgstRate: 2.5,
        defaultIgstRate: 5,
      },
    });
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

describe('Adding another business', () => {
  it('copies how the open business bills, opens the new one and goes Home', async () => {
    const { user, store, created } = open('/business/new', [first]);
    expect(await screen.findByText('Same as Patel Scaffold')).toBeInTheDocument();
    expect(
      screen.getByText('GST 12%, bills every week, customers pay within 30 days')
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Business name/), 'Patel Shuttering');
    await user.click(screen.getByRole('button', { name: 'Add business' }));
    expect(await screen.findByText('Home page')).toBeInTheDocument();
    expect(created[0]).toMatchObject({
      name: 'Patel Shuttering',
      settings: { billingCycle: 'weekly', defaultTaxRate: 12, defaultPaymentDueDays: 30 },
    });
    expect(created[0].settings).not.toHaveProperty('billTerms');
    expect(store.getState().auth.currentBusinessId).toBe('new-1');
  });

  it('billing can be changed first, and an error stays on the page', async () => {
    const { user, created } = open('/business/new', [first]);
    await user.click(await screen.findByRole('button', { name: 'Change' }));
    await user.click(screen.getByRole('radio', { name: 'No' }));
    await user.type(screen.getByLabelText(/Business name/), 'Patel Two');
    server.use(
      http.post(
        apiUrl('/businesses'),
        () => HttpResponse.json({ success: false, message: 'Nope' }, { status: 400 }),
        { once: true }
      )
    );
    await user.click(screen.getByRole('button', { name: 'Add business' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nope');
    await user.click(screen.getByRole('button', { name: 'Add business' }));
    await waitFor(() => expect(created).toHaveLength(1));
    expect(created[0]).toMatchObject({ settings: { defaultTaxRate: 0, billingCycle: 'weekly' } });
  });
});
