/**
 * @file Gives the app shell the person's access in the open business. Until the server answers it
 * is their last known role here (`lastRole.ts`); someone new to this device has no access yet, so
 * nothing shows that would have to disappear again.
 */
import { useEffect, useMemo, type ReactNode } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useMyMembership } from '../hooks/useMyMembership';
import { AccessContext } from './AccessContext';
import { readLastRole, saveLastRole } from './lastRole';
import { accessOf, type Role } from './permissions';

export function AccessGate({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { currentBusinessId } = useCurrentBusiness();
  const { role, employeeId } = useMyMembership();
  const userId = user?.id;

  useEffect(() => {
    if (role && userId && currentBusinessId)
      saveLastRole(userId, currentBusinessId, { role: role as Role, employeeId });
  }, [role, employeeId, userId, currentBusinessId]);

  const access = useMemo(() => {
    if (role) return accessOf(role as Role, employeeId);
    const last = readLastRole(userId, currentBusinessId);
    return accessOf(last?.role, last?.employeeId);
  }, [role, employeeId, userId, currentBusinessId]);

  return <AccessContext.Provider value={access}>{children}</AccessContext.Provider>;
}
