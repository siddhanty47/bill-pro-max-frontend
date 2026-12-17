import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { IosInstallSheet } from './IosInstallSheet';

describe('IosInstallSheet', () => {
  it('explains Add to Home Screen', () => {
    render(<IosInstallSheet isOpen onClose={() => {}} />);
    expect(screen.getByRole('dialog', { name: 'Install BillProMax' })).toBeInTheDocument();
    expect(
      screen.getByText('Tap the Share button, then "Add to Home Screen".')
    ).toBeInTheDocument();
  });

  it('closes from the Got it button', async () => {
    const onClose = vi.fn();
    render(<IosInstallSheet isOpen onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('renders nothing when closed', () => {
    render(<IosInstallSheet isOpen={false} onClose={() => {}} />);
    expect(screen.queryByText('Install BillProMax')).toBeNull();
  });
});
