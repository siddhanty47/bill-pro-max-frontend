import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readCss } from '../../test/readCss';
import { MenuList, type MenuSection } from './MenuList';

const yard = (onSelect = vi.fn()): MenuSection => ({
  id: 'yard',
  label: 'Yard',
  tint: 'teal',
  rows: [
    {
      kind: 'link',
      id: '/inventory',
      label: 'Inventory',
      icon: 'inventory',
      count: { value: 38 },
      onSelect,
    },
    {
      kind: 'link',
      id: '/bills',
      label: 'Bills',
      icon: 'bills',
      count: { value: 170, label: 'overdue', tone: 'danger' },
      onSelect,
    },
  ],
});

describe('MenuList', () => {
  it('renders a labelled card per section with its tint', () => {
    render(<MenuList sections={[yard()]} />);
    expect(screen.getByRole('heading', { name: 'Yard' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Yard' })).toHaveAttribute('data-tint', 'teal');
  });

  it('shows counts in words with their tone', () => {
    render(<MenuList sections={[yard()]} />);
    const bills = screen.getByRole('button', { name: /Bills.*170 overdue/ });
    expect(bills.querySelector('[data-tone="danger"]')).toHaveTextContent('170 overdue');
    const inv = screen.getByRole('button', { name: /Inventory/ });
    expect(inv.querySelector('[data-tone="muted"]')).toHaveTextContent('38');
  });

  it('runs a row on tap', async () => {
    const onSelect = vi.fn();
    render(<MenuList sections={[yard(onSelect)]} />);
    await userEvent.click(screen.getByRole('button', { name: /Inventory/ }));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('draws a danger row without a chevron', () => {
    render(
      <MenuList
        sections={[
          {
            id: 's',
            label: 'Settings',
            tint: 'neutral',
            rows: [
              {
                kind: 'link',
                id: 'out',
                label: 'Log out',
                icon: 'logout',
                tone: 'danger',
                chevron: false,
                onSelect: vi.fn(),
              },
              {
                kind: 'link',
                id: 'biz',
                label: 'Business settings',
                icon: 'settings',
                onSelect: vi.fn(),
              },
            ],
          },
        ]}
      />
    );
    const out = screen.getByRole('button', { name: 'Log out' });
    expect(out).toHaveAttribute('data-tone', 'danger');
    expect(out.querySelector('[data-chevron]')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Business settings' }).querySelector('[data-chevron]')
    ).not.toBeNull();
  });

  it('renders a control row as its control, not a button', async () => {
    const onSelect = vi.fn();
    const onToggle = vi.fn();
    render(
      <MenuList
        sections={[
          {
            id: 's',
            tint: 'neutral',
            rows: [
              { kind: 'link', id: 'a', label: 'Team', icon: 'team', onSelect },
              {
                kind: 'control',
                id: 'theme',
                label: 'Theme',
                icon: 'theme',
                control: (
                  <button type="button" onClick={onToggle}>
                    Light
                  </button>
                ),
              },
            ],
          },
        ]}
      />
    );
    expect(screen.queryByRole('button', { name: /Theme/ })).not.toBeInTheDocument();
    expect(screen.getByText('Theme')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Light' }));
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('skips sections with no rows', () => {
    render(<MenuList sections={[{ id: 'e', label: 'Empty', tint: 'blue', rows: [] }, yard()]} />);
    expect(screen.queryByRole('heading', { name: 'Empty' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('list')).toHaveLength(1);
  });

  it('colours chips from the tint tokens, defined for both themes', async () => {
    const css = await readCss('src/components/shell/MenuList.module.css');
    expect(css).toContain('var(--tint-teal');
    const globals = await readCss('src/globals.css');
    const light = globals.slice(globals.indexOf(":root[data-theme='light']"));
    for (const t of ['teal', 'blue', 'amber']) {
      expect(globals.slice(0, globals.indexOf(":root[data-theme='light']"))).toContain(
        `--tint-${t}:`
      );
      expect(light).toContain(`--tint-${t}:`);
      expect(globals).toContain(`--tint-${t}-bg:`);
    }
  });

  it('keeps the space between a pill number and its word (flex drops the text space)', async () => {
    const css = await readCss('src/components/shell/MenuList.module.css');
    expect(css).toMatch(
      /\.count\[data-tone='warning'\] \{[^}]*display: inline-flex;[^}]*gap: var\(--space-1\)/
    );
  });
});
