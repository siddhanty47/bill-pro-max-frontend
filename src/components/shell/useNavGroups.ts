/**
 * @file The app's sections the signed-in user may open: `navGroups` without the items marked
 * `managersOnly` unless the user is an owner or manager of the current business.
 */
import { useMemo } from 'react';
import { useCanManageEmployees } from '../../hooks/useCanManageEmployees';
import { navGroups, type NavGroup } from './navConfig';

export function useNavGroups(): NavGroup[] {
  const canManage = useCanManageEmployees();
  return useMemo(
    () =>
      navGroups
        .map(g => ({ ...g, items: g.items.filter(i => canManage || !i.managersOnly) }))
        .filter(g => g.items.length > 0),
    [canManage]
  );
}
