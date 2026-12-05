import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { BackLink } from './BackLink';

describe('BackLink', () => {
  it('links back with the label shown and "Back to …" as its name', () => {
    render(
      <MemoryRouter>
        <BackLink to="/reports" label="All reports" className="placed" />
      </MemoryRouter>
    );
    const link = screen.getByRole('link', { name: 'Back to All reports' });
    expect(link).toHaveAttribute('href', '/reports');
    expect(link).toHaveTextContent('All reports');
    expect(link.className).toContain('placed');
  });
});
