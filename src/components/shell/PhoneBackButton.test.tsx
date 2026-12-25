import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { PageTitleProvider } from './PageTitleContext';
import { BackProvider } from './BackProvider';
import { PhoneBackButton } from './PhoneBackButton';
import { BackLink } from '../ui/BackLink';
import { resetNavHistory } from '../../navigation/navHistory';

beforeEach(() => {
  resetNavHistory();
  window.history.replaceState(null, '', '/');
});

function app(initial: string) {
  const shell = (page: React.ReactNode) => (
    <BackProvider>
      <PageTitleProvider>
        <header>
          <PhoneBackButton />
        </header>
        {page}
      </PageTitleProvider>
    </BackProvider>
  );
  return createMemoryRouter(
    [
      { path: '/', element: shell(<h2>Home page</h2>) },
      { path: '/inventory', element: shell(<h2>Inventory list</h2>) },
      { path: '/reports', element: shell(<h2>Reports list</h2>) },
      {
        path: '/reports/:type',
        element: shell(<BackLink to="/reports" label="All reports" />),
      },
    ],
    { initialEntries: [initial] }
  );
}

describe('PhoneBackButton', () => {
  it('is not shown on Home', () => {
    render(<RouterProvider router={app('/')} />);
    expect(screen.queryByRole('button', { name: /^Back to/ })).not.toBeInTheDocument();
  });

  it('is shown on a list page and goes up to Home when opened directly', async () => {
    const router = app('/inventory');
    render(<RouterProvider router={router} />);
    await userEvent.click(screen.getByRole('button', { name: 'Back to Home' }));
    expect(router.state.location.pathname).toBe('/');
    expect(router.state.historyAction).toBe('REPLACE');
  });

  it("uses the page BackLink's fallback and label instead of drawing a link", async () => {
    const router = app('/reports/sales');
    render(<RouterProvider router={router} />);
    const back = await screen.findByRole('button', { name: 'Back to All reports' });
    expect(screen.queryByRole('link', { name: /Back to/ })).not.toBeInTheDocument();
    await userEvent.click(back);
    expect(router.state.location.pathname).toBe('/reports');
  });
});
