import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useBillDateFollowsPeriodEnd } from './useBillDateFollowsPeriodEnd';

describe('useBillDateFollowsPeriodEnd', () => {
  it('writes each new period end until the bill date is edited', () => {
    const setBillDate = vi.fn();
    const { result, rerender } = renderHook(
      ({ end }: { end: string | undefined }) => useBillDateFollowsPeriodEnd(end, setBillDate),
      { initialProps: { end: '2026-03-31' as string | undefined } }
    );
    expect(setBillDate).toHaveBeenLastCalledWith('2026-03-31');
    rerender({ end: undefined });
    expect(setBillDate).toHaveBeenCalledTimes(1);
    act(() => result.current.markEdited());
    rerender({ end: '2026-04-30' });
    expect(setBillDate).toHaveBeenCalledTimes(1);
  });
});
