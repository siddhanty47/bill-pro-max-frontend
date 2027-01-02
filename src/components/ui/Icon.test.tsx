import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { Icon, type IconName } from './Icon';

const names: IconName[] = [
  'theme',
  'dashboard',
  'inventory',
  'parties',
  'agreements',
  'challans',
  'bills',
  'notes',
  'payments',
  'team',
  'search',
  'bell',
  'chat',
  'help',
  'chevron-down',
  'chevron-left',
  'chevron-right',
  'plus',
  'minus',
  'calendar',
  'close',
  'menu',
  'more',
  'edit',
  'arrow-left',
  'arrow-right',
  'arrow-up',
  'arrow-down',
  'rupee',
  'settings',
  'logout',
  'paperclip',
  'mic',
  'stop',
  'lock',
  'spark',
  'warning',
  'brand',
];

describe('Icon', () => {
  it.each(names)('renders the %s icon', name => {
    const { container } = render(<Icon name={name} />);
    const svg = container.querySelector('svg');
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg?.querySelector('path, rect, circle')).toBeInTheDocument();
  });

  it('applies size and className', () => {
    const { container } = render(<Icon name="plus" size={24} className="x" />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('width', '24');
    expect(svg).toHaveClass('x');
  });

  it('draws the assistant as its figure, standing still and a little larger', () => {
    const { container } = render(<Icon name="spark" size={22} />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('data-mood', 'still');
    expect(svg).toHaveAttribute('width', '28');
  });

  it('draws the brand mark as three filled coin stacks of 2, 3 and 5', () => {
    const { container } = render(<Icon name="brand" />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('fill', 'currentColor');
    const coins = [...container.querySelectorAll('rect')];
    expect(coins).toHaveLength(10);
    const perColumn = new Map<string | null, number>();
    for (const c of coins)
      perColumn.set(c.getAttribute('x'), (perColumn.get(c.getAttribute('x')) ?? 0) + 1);
    expect([...perColumn.values()]).toEqual([2, 3, 5]);
  });
});
