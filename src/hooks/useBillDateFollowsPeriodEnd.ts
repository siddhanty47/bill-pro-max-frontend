import { useEffect, useRef } from 'react';

/**
 * Keeps a bill form's Bill date on the period end (a March bill is dated 31 March, so it
 * lands in the right GST month and financial year) until the user edits the bill date.
 * @param periodEnd - The form's period end (yyyy-mm-dd)
 * @param setBillDate - Writes the form's bill date (keep it stable: wrap it in useCallback)
 * @returns `markEdited`, to call from the bill date input's onChange
 */
export function useBillDateFollowsPeriodEnd(
  periodEnd: string | undefined,
  setBillDate: (date: string) => void
): { markEdited: () => void } {
  const edited = useRef(false);

  useEffect(() => {
    if (!edited.current && periodEnd) setBillDate(periodEnd);
  }, [periodEnd, setBillDate]);

  return {
    markEdited: () => {
      edited.current = true;
    },
  };
}
