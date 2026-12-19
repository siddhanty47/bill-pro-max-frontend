/** Whether the signed-in user may add employees in the current business (owner or manager). */
import { useGetMembersQuery } from '../api/memberApi';
import { useAuth } from './useAuth';
import { useCurrentBusiness } from './useCurrentBusiness';

export function useCanManageEmployees(): boolean {
  const { user } = useAuth();
  const { currentBusinessId } = useCurrentBusiness();
  const { data } = useGetMembersQuery(currentBusinessId ?? '', { skip: !currentBusinessId });
  const role = data?.data?.find(m => m.userId === user?.id)?.role;
  return role === 'owner' || role === 'manager';
}
