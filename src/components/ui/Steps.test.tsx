import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Steps } from './Steps';

const steps = ['Scan', 'Review', 'Create'];

describe('Steps', () => {
  it('marks the current step and ticks the ones before it', () => {
    render(<Steps steps={steps} current={1} label="Scan progress" />);
    expect(screen.getByRole('list', { name: 'Scan progress' })).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(items.map(i => i.getAttribute('aria-current'))).toEqual([null, 'step', null]);
    expect(items.map(i => i.textContent)).toEqual(['Scan', '2Review', '3Create']);
    expect(items[0].querySelector('svg')).toBeInTheDocument();
  });

  it('ticks every step once all are done', () => {
    render(<Steps steps={steps} current={3} label="Scan progress" className="place" />);
    expect(screen.getAllByRole('listitem').map(i => i.textContent)).toEqual(steps);
    expect(screen.getByRole('list')).toHaveClass('place');
  });
});
