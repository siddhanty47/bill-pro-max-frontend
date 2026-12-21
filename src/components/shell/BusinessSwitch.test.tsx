import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { http } from 'msw';
import { useLocation } from 'react-router-dom';
import { BusinessCard, BusinessTitleMenu } from './BusinessSwitch';
import { PageTitleProvider } from './PageTitleContext';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { readCss } from '../../test/readCss';
import type { Business } from '../../types';

const patel = { _id: 'biz-1', name: 'Patel Scaffold Co.' } as Business;
const sharma = { _id: 'biz-2', name: 'Sharma Shuttering' } as Business;

function useBusinesses(list: Business[]) {
  server.use(http.get(apiUrl('/businesses'), () => ok(list)));
}

function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{pathname + search}</div>;
}

describe('BusinessTitleMenu', () => {
  it('opens Settings, Add business and the other businesses from the title, and switches', async () => {
    useBusinesses([patel, sharma]);
    const onAdd = vi.fn();
    const { user, store } = renderWithProviders(
      <>
        <BusinessTitleMenu onAddBusiness={onAdd} />
        <Where />
      </>,
      { preloadedState: signedIn() }
    );
    const trigger = await screen.findByRole('button', { name: 'Patel Scaffold Co.' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');

    await user.click(trigger);
    const menu = screen.getByRole('menu', { name: 'Business' });
    const items = within(menu)
      .getAllByRole('menuitem')
      .map(i => i.textContent);
    expect(items).toEqual(['Settings', 'Add business', 'Sharma Shuttering']);
    expect(within(menu).getByText('Switch business')).toBeInTheDocument();

    await user.click(within(menu).getByRole('menuitem', { name: 'Sharma Shuttering' }));
    expect(store.getState().auth.currentBusinessId).toBe('biz-2');
  });

  it('calls onAddBusiness and has no switch list with one business', async () => {
    useBusinesses([patel]);
    const onAdd = vi.fn();
    const { user } = renderWithProviders(<BusinessTitleMenu onAddBusiness={onAdd} />, {
      preloadedState: signedIn(),
    });
    await user.click(await screen.findByRole('button', { name: 'Patel Scaffold Co.' }));
    expect(screen.queryByText('Switch business')).not.toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Add business' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it('goes to business settings', async () => {
    useBusinesses([patel]);
    const { user } = renderWithProviders(
      <>
        <BusinessTitleMenu onAddBusiness={() => {}} />
        <Where />
      </>,
      { preloadedState: signedIn() }
    );
    await user.click(await screen.findByRole('button', { name: 'Patel Scaffold Co.' }));
    await user.click(screen.getByRole('menuitem', { name: 'Settings' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/business');
  });
});

describe('BusinessCard', () => {
  it('shows the open business in large type and opens the business sheet', async () => {
    useBusinesses([patel, sharma]);
    const { user } = renderWithProviders(
      <PageTitleProvider>
        <BusinessCard />
        <Where />
      </PageTitleProvider>,
      { preloadedState: signedIn() }
    );
    const card = await screen.findByRole('button', { name: /Patel Scaffold Co\./ });
    expect(card).toHaveTextContent('Business');
    expect(card).toHaveTextContent('PSC');
    await user.click(card);
    expect(screen.getByTestId('where')).toHaveTextContent('/?panel=business');
  });

  it('renders nothing outside the phone shell (no sheet to open there)', async () => {
    useBusinesses([patel]);
    renderWithProviders(
      <>
        <BusinessCard />
        <BusinessTitleMenu onAddBusiness={() => {}} />
      </>,
      { preloadedState: signedIn() }
    );
    await screen.findByRole('button', { name: 'Patel Scaffold Co.' });
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('wraps a long name instead of cutting it off', async () => {
    const css = await readCss('src/components/shell/BusinessSwitch.module.css');
    const name = css.slice(css.indexOf('.cardName {'));
    expect(name.slice(0, name.indexOf('}'))).toMatch(/overflow-wrap: anywhere;/);
    expect(name.slice(0, name.indexOf('}'))).not.toMatch(/ellipsis|nowrap/);
  });
});
