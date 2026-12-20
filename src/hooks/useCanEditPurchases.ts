/**
 * Whether the signed-in user may add, edit and delete purchases in the current business: owner,
 * manager or accountant (the backend's payment permissions).
 */
import { useGetMembersQuery } from '../api/memberApi';
import { useAuth } from './useAuth';
import { useCurrentBusiness } from './useCurrentBusiness';

const CAN_EDIT = ['owner', 'manager', 'accountant'];

export function useCanEditPurchases(): boolean {
  const { user } = useAuth();
  const { currentBusinessId } = useCurrentBusiness();
  const { data } = useGetMembersQuery(currentBusinessId ?? '', { skip: !currentBusinessId });
  const role = data?.data?.find(m => m.userId === user?.id)?.role;
  return role !== undefined && CAN_EDIT.includes(role);
}
