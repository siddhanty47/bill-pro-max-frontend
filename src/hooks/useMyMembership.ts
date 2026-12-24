/** The signed-in user's role in the current business and the employee their login is linked to. */
import { useGetMyMembershipQuery } from '../api/memberApi';
import { useCurrentBusiness } from './useCurrentBusiness';

export interface MyMembershipState {
  role?: string;
  employeeId: string | null;
  isLoading: boolean;
}

export function useMyMembership(): MyMembershipState {
  const { currentBusinessId } = useCurrentBusiness();
  const { data, isLoading } = useGetMyMembershipQuery(currentBusinessId ?? '', {
    skip: !currentBusinessId,
  });
  return {
    role: data?.data?.role,
    employeeId: data?.data?.employeeId ?? null,
    isLoading,
  };
}
