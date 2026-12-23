/**
 * The signed-in user's role in the current business (undefined while loading or not a member).
 */
import { useGetMembersQuery } from '../api/memberApi';
import type { BusinessMember } from '../types';
import { useAuth } from './useAuth';
import { useCurrentBusiness } from './useCurrentBusiness';

export function useBusinessRole(): BusinessMember['role'] | undefined {
  const { user } = useAuth();
  const { currentBusinessId } = useCurrentBusiness();
  const { data } = useGetMembersQuery(currentBusinessId ?? '', { skip: !currentBusinessId });
  return data?.data?.find(m => m.userId === user?.id)?.role;
}
