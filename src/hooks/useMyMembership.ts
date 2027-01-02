/** The signed-in user's role in the current business and the employee their login is linked to. */
import { useGetMyMembershipQuery } from '../api/memberApi';
import { useCurrentBusiness } from './useCurrentBusiness';

export interface MyMembershipState {
  role?: string;
  employeeId: string | null;
  isLoading: boolean;
  error?: unknown;
  refetch: () => void;
}

export function useMyMembership(): MyMembershipState {
  const { currentBusinessId } = useCurrentBusiness();
  // `currentData`: after switching business, the role in the last one must not show
  const { currentData, isFetching, isUninitialized, error, refetch } = useGetMyMembershipQuery(
    currentBusinessId ?? '',
    { skip: !currentBusinessId }
  );
  return {
    role: currentData?.data?.role,
    employeeId: currentData?.data?.employeeId ?? null,
    isLoading: !currentData && isFetching,
    error,
    refetch: () => {
      if (!isUninitialized) void refetch();
    },
  };
}
