/**
 * Fixes "today" for a test file (only `Date`; timers run as usual). Dates of the current year are
 * shown without the year, so a test that expects "18 Nov" must say which year it is.
 */
import { afterEach, beforeEach, vi } from 'vitest';

export function fixToday(iso: string): void {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(iso) });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
}
