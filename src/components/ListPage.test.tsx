import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../test/render';
import { stubPhone } from '../test/phone';
import { ListPage, type ListPageProps } from './ListPage';

afterEach(() => vi.unstubAllGlobals());

const run = vi.fn();
const setup = (over: Partial<ListPageProps> = {}, route = '/bills') =>
  renderWithProviders(
    <ListPage
      title="Bills"
      idPrefix="bills"
      create={{ label: 'Generate bill', onClick: () => {} }}
      primary={<button>Generate bill (header)</button>}
      figures={<p>₹21,48,300</p>}
      menus={[
        { label: 'Tools', items: [{ id: 'b', label: 'Bulk generate', onSelect: run }] },
        { label: 'Reports', items: [] },
      ]}
      {...over}
    >
      <p>the list</p>
    </ListPage>,
    { route }
  );

describe('ListPage', () => {
  it('phones: the list first, figures and tools written out on Overview', async () => {
    stubPhone();
    const { user } = setup();
    expect(screen.getByText('the list')).toBeInTheDocument();
    expect(screen.queryByText('₹21,48,300')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate bill' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Overview' }));
    expect(screen.getByText('₹21,48,300')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Reports' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Bulk generate' }));
    expect(run).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('tab', { name: 'Bills' }));
    expect(screen.getByText('the list')).toBeInTheDocument();
  });

  it('phones: opens on Overview from the URL, and hands its own tabs back to the page', async () => {
    stubPhone();
    const onTabChange = vi.fn();
    const { user } = setup(
      {
        tabs: [
          { id: 'all', label: 'All bills' },
          { id: 'not-billed', label: 'Not billed' },
        ],
        activeTab: 'all',
        onTabChange,
      },
      '/bills?tab=overview'
    );
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('tab', { name: 'Not billed' }));
    expect(onTabChange).toHaveBeenCalledWith('not-billed');
  });

  it('phones: no tabs when there is nothing for an Overview', () => {
    stubPhone();
    setup({ figures: undefined, menus: [] });
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.getByText('the list')).toBeInTheDocument();
  });

  it('desktop: figures above the list and named menus in the header', () => {
    stubPhone(false);
    setup();
    expect(screen.getByText('₹21,48,300')).toBeInTheDocument();
    expect(screen.getByText('the list')).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tools' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reports' })).not.toBeInTheDocument();
  });
});
