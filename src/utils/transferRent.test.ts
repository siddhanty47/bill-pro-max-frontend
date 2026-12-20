import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rentDayText } from './transferRent';

beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-19T06:00:00Z'), toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

describe('rentDayText', () => {
  it.each([
    ['receiving', 'Sending site pays to 9 Jun, receiving site pays from 10 Jun'],
    ['sending', 'Sending site pays to 10 Jun, receiving site pays from 11 Jun'],
    ['both', 'Both sites pay for 10 Jun'],
  ] as const)('%s', (choice, text) => {
    expect(rentDayText('2026-06-10', choice)).toBe(text);
    expect(rentDayText('2026-06-10T00:00:00.000Z', choice)).toBe(text);
  });

  it('crosses a month', () => {
    expect(rentDayText('2026-07-01', 'receiving')).toBe(
      'Sending site pays to 30 Jun, receiving site pays from 1 Jul'
    );
  });

  it('is empty without a date', () => expect(rentDayText('', 'both')).toBe(''));
});
