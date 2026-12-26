import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../test/render';
import { ActionList } from './ActionList';

describe('ActionList', () => {
  it('lists the actions under a heading, danger last, and runs them', async () => {
    const run = vi.fn();
    const { user } = renderWithProviders(
      <ActionList
        title="Tools"
        items={[
          { id: 'x', label: 'Delete all', tone: 'danger', onSelect: vi.fn() },
          { id: 'g', label: 'Bulk generate', icon: 'copy', onSelect: run },
        ]}
      />
    );
    expect(screen.getByRole('heading', { name: 'Tools' })).toBeInTheDocument();
    expect(screen.getAllByRole('button').map(b => b.textContent)).toEqual([
      'Bulk generate',
      'Delete all',
    ]);
    await user.click(screen.getByRole('button', { name: 'Bulk generate' }));
    expect(run).toHaveBeenCalledOnce();
  });

  it('says why an action is unavailable and does not run it', async () => {
    const run = vi.fn();
    const { user } = renderWithProviders(
      <ActionList
        title="Tools"
        items={[
          {
            id: 'g',
            label: 'Refresh',
            disabled: true,
            disabledReason: 'Nothing to do',
            onSelect: run,
          },
        ]}
      />
    );
    await user.click(screen.getByRole('button', { name: /Refresh.*Nothing to do/ }));
    expect(run).not.toHaveBeenCalled();
  });

  it('renders nothing when empty', () => {
    renderWithProviders(<ActionList title="Tools" items={[]} />);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });
});
