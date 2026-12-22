import { useCallback, useState } from 'react';

const keyOf = (businessId: string): string => `bpm:lastAccount:${businessId}`;

/** Storage is only a convenience here: blocked or full storage is ignored */
function read(key: string): string | undefined {
  try {
    return localStorage.getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore: the payment is already saved; the default just won't be remembered
  }
}

/** The money account this browser last saved a payment to, per business (localStorage) */
export function useLastAccount(
  businessId: string | null | undefined
): [string | undefined, (id: string) => void] {
  const [last, setLast] = useState<string | undefined>(() =>
    businessId ? read(keyOf(businessId)) : undefined
  );
  const remember = useCallback(
    (id: string) => {
      if (!businessId) return;
      write(keyOf(businessId), id);
      setLast(id);
    },
    [businessId]
  );
  return [last, remember];
}
