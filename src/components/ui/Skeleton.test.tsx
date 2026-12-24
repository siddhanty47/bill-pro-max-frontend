import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { Skeleton, SkeletonGroup } from './Skeleton';

describe('Skeleton', () => {
  it('is a decorative line by default', () => {
    const { container } = render(<Skeleton />);
    const bone = container.firstChild as HTMLElement;
    expect(bone).toHaveClass('bone', 'line');
    expect(bone).toHaveAttribute('aria-hidden', 'true');
  });

  it.each(['line', 'block', 'circle', 'title'] as const)('renders the %s shape', shape => {
    const { container } = render(<Skeleton shape={shape} className="size" />);
    expect(container.firstChild).toHaveClass('bone', shape, 'size');
  });

  it('shimmers with tokens only, and has a shimmer animation', () => {
    const css = readFileSync(resolve(__dirname, 'Skeleton.module.css'), 'utf8');
    expect(css).toMatch(/@keyframes shimmer/);
    expect(css).toMatch(/var\(--border-subtle\)/);
    expect(css).toMatch(/var\(--bg-hover\)/);
  });
});

describe('SkeletonGroup', () => {
  it('announces one loading status named by its label', () => {
    render(
      <SkeletonGroup label="Loading dashboard">
        <Skeleton />
        <Skeleton />
      </SkeletonGroup>
    );
    const status = screen.getByRole('status', { name: 'Loading dashboard' });
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(status.querySelectorAll('[aria-hidden="true"]')).toHaveLength(2);
  });
});
