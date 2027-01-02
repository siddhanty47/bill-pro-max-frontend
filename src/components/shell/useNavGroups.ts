/**
 * @file The app's sections for the signed-in user: their role's menu (`navGroupsFor`) without the
 * pages they may not open, without `linkedOnly` items unless their login is linked to an employee
 * and without `platformOnly` items unless `user.platformAdmin`. Empty until the role is known.
 */
import { useMemo } from 'react';
import { useAccess } from '../../access/AccessContext';
import { mayOpen } from '../../access/pages';
import { useAuth } from '../../hooks/useAuth';
import { navGroupsFor, type NavGroup, type NavItem } from './navConfig';

export function useNavGroups(): NavGroup[] {
  const access = useAccess();
  const { user } = useAuth();
  const platformAdmin = Boolean(user?.platformAdmin);
  return useMemo(() => {
    if (!access.role) return [];
    const show = (i: NavItem): boolean => {
      if (i.platformOnly) return platformAdmin;
      if (i.linkedOnly) return access.employeeId !== null;
      // The employee role has nothing but its own attendance
      return access.role !== 'employee' && mayOpen(access, i.path);
    };
    return navGroupsFor(access.role)
      .map(g => ({ ...g, items: g.items.filter(show) }))
      .filter(g => g.items.length > 0);
  }, [access, platformAdmin]);
}
