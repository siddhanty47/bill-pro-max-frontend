import { useCallback, useState } from 'react';

const keyOf = (businessId: string): string => `bpm:lastAccount:${businessId}`;

/** The money account this browser last saved a payment to, per business (localStorage) */
export function useLastAccount(
  businessId: string | null | undefined
): [string | undefined, (id: string) => void] {
  const [last, setLast] = useState<string | undefined>(() =>
    businessId ? (localStorage.getItem(keyOf(businessId)) ?? undefined) : undefined
  );
  const remember = useCallback(
    (id: string) => {
      if (!businessId) return;
      localStorage.setItem(keyOf(businessId), id);
      setLast(id);
    },
    [businessId]
  );
  return [last, remember];
}
