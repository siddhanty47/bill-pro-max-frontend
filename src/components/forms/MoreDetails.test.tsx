import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { MoreDetails } from './MoreDetails';

describe('MoreDetails', () => {
  it('starts collapsed and opens on its summary', async () => {
    const user = userEvent.setup();
    render(
      <MoreDetails>
        <label>
          Notes <input />
        </label>
      </MoreDetails>
    );
    const details = screen.getByText('More details').closest('details')!;
    expect(details).not.toHaveAttribute('open');
    await user.click(screen.getByText('More details'));
    expect(details).toHaveAttribute('open');
  });

  it('takes a custom label', () => {
    render(<MoreDetails label="Optional">x</MoreDetails>);
    expect(screen.getByText('Optional')).toBeInTheDocument();
  });
});
