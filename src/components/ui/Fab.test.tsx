import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderWithProviders } from '../../test/render';
import { readCss } from '../../test/readCss';
import { Fab } from './Fab';

describe('Fab', () => {
  it('runs its action', async () => {
    const onClick = vi.fn();
    const { user } = renderWithProviders(<Fab label="Add item" onClick={onClick} />);
    await user.click(screen.getByRole('button', { name: 'Add item' }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('links when given a path', () => {
    renderWithProviders(<Fab label="New quotation" to="/quotations/new" />);
    expect(screen.getByRole('link', { name: 'New quotation' })).toHaveAttribute(
      'href',
      '/quotations/new'
    );
  });

  it('offers a choice in a sheet', async () => {
    const delivery = vi.fn();
    const { user } = renderWithProviders(
      <Fab
        label="New challan"
        choices={[
          { id: 'd', label: 'Delivery', onSelect: delivery },
          { id: 'r', label: 'Return', onSelect: vi.fn() },
        ]}
      />
    );
    await user.click(screen.getByRole('button', { name: 'New challan' }));
    const sheet = screen.getByRole('dialog', { name: 'New challan' });
    await user.click(within(sheet).getByRole('menuitem', { name: 'Delivery' }));
    expect(delivery).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog', { name: 'New challan' })).not.toBeInTheDocument();
  });

  it('sits above the bottom bar and hides under modals and bulk bars', async () => {
    const css = await readCss('src/components/ui/Fab.module.css');
    expect(css).toContain('var(--phone-nav-height');
    expect(css).toContain('data-modal-open');
    expect(css).toContain('data-bulk-bar');
  });
});
