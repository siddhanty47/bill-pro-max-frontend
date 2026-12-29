/**
 * @file The app's sections the signed-in user may open: `navGroups` without `managersOnly`
 * items unless the user is an owner or manager of the current business, and without
 * `linkedOnly` items unless their login is linked to an employee. The `employee` role sees
 * only the `linkedOnly` items. `platformOnly` items need `user.platformAdmin`.
 */
import { useMemo } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useMyMembership } from '../../hooks/useMyMembership';
import { navGroups, type NavGroup, type NavItem } from './navConfig';

export function useNavGroups(): NavGroup[] {
  const { role, employeeId } = useMyMembership();
  const { user } = useAuth();
  const platformAdmin = Boolean(user?.platformAdmin);
  return useMemo(() => {
    const canManage = role === 'owner' || role === 'manager';
    const linked = employeeId !== null;
    const show = (i: NavItem): boolean => {
      if (i.platformOnly) return platformAdmin;
      if (role === 'employee') return Boolean(i.linkedOnly) && linked;
      return (canManage || !i.managersOnly) && (linked || !i.linkedOnly);
    };
    return navGroups
      .map(g => ({ ...g, items: g.items.filter(show) }))
      .filter(g => g.items.length > 0);
  }, [role, employeeId, platformAdmin]);
}
