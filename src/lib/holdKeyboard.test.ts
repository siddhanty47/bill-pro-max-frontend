import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { holdKeyboard } from './holdKeyboard';

describe('holdKeyboard', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('focuses a hidden text field at once, and removes it when the real one takes over', async () => {
    const real = document.createElement('input');
    document.body.append(real);
    holdKeyboard();
    const stand = document.activeElement;
    expect(stand).toBeInstanceOf(HTMLInputElement);
    expect(stand).not.toBe(real);
    expect(stand).toHaveAttribute('aria-hidden', 'true');

    real.focus();
    expect(document.activeElement).toBe(real);
    await Promise.resolve();
    expect(stand).not.toBeInTheDocument();
    vi.runAllTimers();
    expect(document.activeElement).toBe(real);
  });

  it('gives up when nothing takes over', async () => {
    holdKeyboard();
    vi.runAllTimers();
    expect(document.querySelector('input')).not.toBeInTheDocument();
  });
});
