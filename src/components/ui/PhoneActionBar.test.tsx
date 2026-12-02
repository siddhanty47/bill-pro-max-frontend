import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PhoneActionBar } from './PhoneActionBar';

describe('PhoneActionBar', () => {
  it('shows why the primary is unavailable and marks the body for the extra room', () => {
    const { unmount } = render(
      <PhoneActionBar reason="The year is closed">
        <button>Confirm</button>
      </PhoneActionBar>
    );
    expect(screen.getByRole('toolbar', { name: 'Actions' })).toHaveTextContent(
      'The year is closedConfirm'
    );
    expect(document.body.getAttribute('data-action-bar')).toBe('reason');
    unmount();
    expect(document.body.hasAttribute('data-action-bar')).toBe(false);
  });
});
