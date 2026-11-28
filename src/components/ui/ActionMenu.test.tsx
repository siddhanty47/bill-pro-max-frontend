import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActionMenu, type ActionItem } from './ActionMenu';

function setPhone(phone: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: phone,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  );
}

afterEach(() => vi.unstubAllGlobals());

function items(overrides: Partial<Record<string, Partial<ActionItem>>> = {}): ActionItem[] {
  return [
    { id: 'delete', label: 'Delete', tone: 'danger', onSelect: vi.fn(), ...overrides.delete },
    { id: 'download', label: 'Download PDF', onSelect: vi.fn(), ...overrides.download },
    {
      id: 'cancel',
      label: 'Cancel challan',
      onSelect: vi.fn(),
      disabled: true,
      disabledReason: 'The year is closed',
      ...overrides.cancel,
    },
  ];
}

function renderMenu(list: ActionItem[]) {
  return render(
    <MemoryRouter>
      <ActionMenu items={list} />
    </MemoryRouter>
  );
}

describe('ActionMenu', () => {
  it('renders nothing without items', () => {
    setPhone(false);
    const { container } = renderMenu([]);
    expect(container).toBeEmptyDOMElement();
  });

  it('desktop: opens a menu, danger items last, selecting runs and closes', async () => {
    setPhone(false);
    const user = userEvent.setup();
    const list = items();
    renderMenu(list);
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    const labels = screen.getAllByRole('menuitem').map(m => m.textContent);
    expect(labels[0]).toBe('Download PDF');
    expect(labels[labels.length - 1]).toBe('Delete');
    await user.click(screen.getByRole('menuitem', { name: 'Download PDF' }));
    expect(list[1].onSelect).toHaveBeenCalled();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('desktop: a disabled item says why and does not run', async () => {
    setPhone(false);
    const user = userEvent.setup();
    const list = items();
    renderMenu(list);
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    const cancel = screen.getByRole('menuitem', { name: /Cancel challan/ });
    expect(cancel).toHaveAttribute('aria-disabled', 'true');
    expect(cancel).toHaveAttribute('title', 'The year is closed');
    await user.click(cancel);
    expect(list[2].onSelect).not.toHaveBeenCalled();
  });

  it('phone: opens a bottom sheet with one row per action', async () => {
    setPhone(true);
    const user = userEvent.setup();
    const list = items();
    renderMenu(list);
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    const sheet = screen.getByRole('dialog', { name: 'More actions' });
    expect(sheet).toHaveTextContent('The year is closed');
    const rows = screen.getAllByRole('menuitem').map(r => r.textContent);
    expect(rows[rows.length - 1]).toBe('Delete');
    await user.click(screen.getByRole('menuitem', { name: /Cancel challan/ }));
    expect(list[2].onSelect).not.toHaveBeenCalled();
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(list[0].onSelect).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('uses a custom trigger label', async () => {
    setPhone(false);
    render(
      <MemoryRouter>
        <ActionMenu label="Bill actions" items={items()} />
      </MemoryRouter>
    );
    expect(screen.getByRole('button', { name: 'Bill actions' })).toBeInTheDocument();
  });
});
