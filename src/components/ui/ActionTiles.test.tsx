import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderWithProviders } from '../../test/render';
import { stubPhone } from '../../test/phone';
import { ActionTiles } from './ActionTiles';
import type { ActionItem } from './ActionMenu';

beforeEach(() => stubPhone());
afterEach(() => vi.unstubAllGlobals());

const item = (id: string, over: Partial<ActionItem> = {}): ActionItem => ({
  id,
  label: id,
  onSelect: vi.fn(),
  ...over,
});
const names = () =>
  within(screen.getByRole('list', { name: 'Actions' }))
    .getAllByRole('button')
    .map(b => b.textContent);

describe('ActionTiles', () => {
  it('renders nothing without actions', () => {
    const { container } = renderWithProviders(<ActionTiles items={[]} />);
    expect(container.querySelector('ul')).toBeNull();
  });

  it('shows up to four, danger last, with the short label but the full name', async () => {
    const report = item('Material on rent report', { short: 'On rent' });
    const { user } = renderWithProviders(
      <ActionTiles items={[item('Delete', { tone: 'danger' }), item('Edit'), report]} />
    );
    expect(names()).toEqual(['Edit', 'On rent', 'Delete']);
    await user.click(screen.getByRole('button', { name: 'Material on rent report' }));
    expect(report.onSelect).toHaveBeenCalledOnce();
  });

  it('puts the rest and anything unavailable under More', async () => {
    const e = item('E');
    const { user } = renderWithProviders(
      <ActionTiles
        items={[
          item('A'),
          item('B', { disabled: true, disabledReason: 'Not yet' }),
          item('C'),
          item('D'),
          e,
        ]}
      />
    );
    expect(names()).toEqual(['A', 'C', 'D', 'More']);
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    const sheet = screen.getByRole('dialog', { name: 'More actions' });
    expect(within(sheet).getByText('Not yet')).toBeInTheDocument();
    await user.click(within(sheet).getByRole('menuitem', { name: 'E' }));
    expect(e.onSelect).toHaveBeenCalledOnce();
  });
});
