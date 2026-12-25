import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, Link, MemoryRouter, RouterProvider } from 'react-router-dom';
import { BackLink } from './BackLink';
import { PageHeader } from './PageHeader';
import { PageTitleProvider } from '../shell/PageTitleContext';
import { BackProvider } from '../shell/BackProvider';
import { PhoneTopBar } from '../shell/PhoneTopBar';
import { resetNavHistory, useRecordNavHistory } from '../../navigation/navHistory';
import { renderWithProviders, signedIn } from '../../test/render';

beforeEach(() => {
  resetNavHistory();
  window.history.replaceState(null, '', '/');
});

function List() {
  useRecordNavHistory();
  return (
    <>
      <PageHeader title="Acme Builders" />
      <Link to="/bills/b1">Open bill</Link>
    </>
  );
}

function Detail() {
  useRecordNavHistory();
  return (
    <>
      <BackLink to="/bills" label="Bills" />
      <h2>Bill B-1</h2>
    </>
  );
}

function app(initial: string[]) {
  const router = createMemoryRouter(
    [
      { path: '/parties/p1', element: <List /> },
      { path: '/bills/:id', element: <Detail /> },
      { path: '/bills', element: <h2>All bills</h2> },
    ],
    { initialEntries: initial, initialIndex: initial.length - 1 }
  );
  let idx = initial.length - 1;
  window.history.replaceState({ idx }, '', initial[idx]);
  router.subscribe(s => {
    if (s.historyAction === 'PUSH') idx += 1;
    if (s.historyAction === 'POP') idx = Math.max(0, idx - 1);
    window.history.replaceState({ idx }, '', s.location.pathname);
  });
  return router;
}

describe('BackLink', () => {
  it('links up to its fallback, named by its label, when opened directly', () => {
    render(
      <MemoryRouter>
        <BackLink to="/reports" label="All reports" className="placed" />
      </MemoryRouter>
    );
    const link = screen.getByRole('link', { name: 'Back to All reports' });
    expect(link).toHaveAttribute('href', '/reports');
    expect(link).toHaveTextContent('All reports');
    expect(link.className).toContain('placed');
  });

  it('goes back to the screen the user came from and names it', async () => {
    const router = app(['/parties/p1']);
    render(<RouterProvider router={router} />);
    await userEvent.click(screen.getByRole('link', { name: 'Open bill' }));
    const back = await screen.findByRole('link', { name: 'Back to Acme Builders' });
    expect(back).toHaveAttribute('href', '/bills');
    await userEvent.click(back);
    expect(router.state.location.pathname).toBe('/parties/p1');
    expect(router.state.historyAction).toBe('POP');
  });

  it('replaces the entry when there is no previous screen', async () => {
    const router = app(['/bills/b1']);
    render(<RouterProvider router={router} />);
    await userEvent.click(screen.getByRole('link', { name: 'Back to Bills' }));
    expect(await screen.findByRole('heading', { name: 'All bills' })).toBeInTheDocument();
    expect(router.state.historyAction).toBe('REPLACE');
  });

  it('hands its fallback to the phone top bar back button', async () => {
    renderWithProviders(
      <BackProvider>
        <PageTitleProvider>
          <PhoneTopBar />
          <BackLink to="/bills" label="Bills" />
        </PageTitleProvider>
      </BackProvider>,
      { preloadedState: signedIn(), route: '/bills/b1' }
    );
    const header = screen.getByRole('banner');
    const arrow = await screen.findByRole('button', { name: 'Back to Bills' });
    expect(header).toContainElement(arrow);
    expect(screen.queryByRole('link', { name: 'Back to Bills' })).not.toBeInTheDocument();
  });
});

describe('desktop default back link (PageHeader)', () => {
  function desktop(initial: string) {
    const page = (node: React.ReactNode) => <BackProvider>{node}</BackProvider>;
    return createMemoryRouter(
      [
        { path: '/', element: page(<PageHeader title="Dashboard" />) },
        { path: '/inventory', element: page(<PageHeader title="Inventory" />) },
        {
          path: '/bills/:id',
          element: page(
            <>
              <BackLink to="/bills" label="Bills" />
              <PageHeader title="Bill B-1" />
            </>
          ),
        },
      ],
      { initialEntries: [initial] }
    );
  }

  it('shows back on a list page, going up to Home when opened directly', async () => {
    const router = desktop('/inventory');
    render(<RouterProvider router={router} />);
    const back = screen.getByRole('link', { name: 'Back to Home' });
    expect(back).toHaveAttribute('href', '/');
    await userEvent.click(back);
    expect(router.state.location.pathname).toBe('/');
    expect(screen.queryByRole('link', { name: /^Back to/ })).not.toBeInTheDocument();
  });

  it("a page's own BackLink replaces it, so there is only one", () => {
    render(<RouterProvider router={desktop('/bills/b1')} />);
    expect(screen.getAllByRole('link', { name: /^Back to/ })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Back to Bills' })).toBeInTheDocument();
  });

  it('nothing outside the app shell', () => {
    render(
      <MemoryRouter initialEntries={['/inventory']}>
        <PageHeader title="Inventory" />
      </MemoryRouter>
    );
    expect(screen.queryByRole('link', { name: /^Back to/ })).not.toBeInTheDocument();
  });
});
