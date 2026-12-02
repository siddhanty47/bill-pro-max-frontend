import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BottomSheet } from './BottomSheet';

describe('BottomSheet', () => {
  it('renders nothing when closed', () => {
    render(
      <BottomSheet isOpen={false} onClose={vi.fn()} title="More actions">
        <p>Body</p>
      </BottomSheet>
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a modal dialog named by its title and locks page scroll', () => {
    const { unmount } = render(
      <BottomSheet isOpen onClose={vi.fn()} title="More actions">
        <p>Body</p>
      </BottomSheet>
    );
    expect(screen.getByRole('dialog', { name: 'More actions' })).toHaveAttribute(
      'aria-modal',
      'true'
    );
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).toBe('');
  });

  it('closes on Escape, the close button and the backdrop, and Escape stops there', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const outer = vi.fn();
    document.addEventListener('keydown', e => e.defaultPrevented || outer());
    render(
      <BottomSheet isOpen onClose={onClose} title="More actions">
        <button>Inside</button>
      </BottomSheet>
    );
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(outer).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(2);
    await user.click(screen.getByTestId('sheet-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(3);
    await user.click(screen.getByRole('button', { name: 'Inside' }));
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
