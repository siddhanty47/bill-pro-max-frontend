import { useMemo, useState } from 'react';
import { useGetAccountsQuery } from '../../api/accountApi';
import { useLastAccount } from '../../hooks/useLastAccount';
import type { Account, Payment } from '../../types';

/**
 * The account a payment form saves to. Starts on `initial` (an edited payment's account), else
 * the last account used here, else the default account for the method (cash → cash, else bank);
 * after a method change it follows the method, until the user picks an account. `available` is
 * false when accounts can't be read (no permission): the form shows no field and the backend
 * picks by method.
 */
export function useAccountChoice(
  businessId: string | null | undefined,
  method: Payment['method'] | undefined,
  initial?: string
): {
  accounts: Account[];
  available: boolean;
  accountId: string;
  pick: (id: string) => void;
  remember: (id: string) => void;
} {
  const { data, isSuccess } = useGetAccountsQuery(
    { businessId: businessId ?? '', includeArchived: !!initial },
    { skip: !businessId }
  );
  const [last, remember] = useLastAccount(businessId);
  const [picked, setPicked] = useState<string | null>(initial ?? null);
  const [firstMethod] = useState(method);
  const accounts = useMemo(
    () => (data ?? []).filter(a => a.isActive || a._id === initial),
    [data, initial]
  );

  const methodChanged = method !== firstMethod;
  const lastUsable = last && accounts.some(a => a._id === last && a.isActive) ? last : '';
  const kind = method === 'cash' ? 'cash' : 'bank';
  const byMethod = accounts.find(a => a.isDefault && a.isActive && a.kind === kind)?._id ?? '';
  const accountId = picked ?? (!methodChanged && lastUsable ? lastUsable : byMethod);

  return { accounts, available: isSuccess, accountId, pick: setPicked, remember };
}
