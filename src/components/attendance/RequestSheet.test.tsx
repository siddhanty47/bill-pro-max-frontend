import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders, signedIn } from '../../test/render';
import { RequestSheet } from './RequestSheet';

describe('RequestSheet', () => {
  it("From and To can't be emptied (the request needs both days)", () => {
    renderWithProviders(<RequestSheet isOpen onClose={vi.fn()} businessId="b1" />, {
      preloadedState: signedIn(),
    });
    for (const label of ['From', 'To']) {
      const box = screen.getByLabelText(label);
      const before = (box as HTMLInputElement).value;
      expect(before).not.toBe('');
      fireEvent.change(box, { target: { value: '' } });
      fireEvent.blur(box);
      expect(box).toHaveValue(before);
    }
  });
});
