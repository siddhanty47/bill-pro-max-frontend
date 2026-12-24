import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { AccountForm } from './AccountForm';
import { renderWithProviders } from '../../test/render';

afterEach(() => vi.useRealTimers());

describe('AccountForm', () => {
  it("starts the opening date on today's IST day", () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-22T20:00:00Z')); // 01:30 on 23 Dec in India
    renderWithProviders(<AccountForm formId="f" onSubmit={vi.fn()} />);
    expect(screen.getByLabelText(/opening date/i)).toHaveValue('23/12/2026');
  });
});
