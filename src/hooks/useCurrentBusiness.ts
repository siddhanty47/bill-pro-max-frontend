/**
 * Hook for current business context
 */
import { useEffect, useCallback } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import type { RootState } from '../store';
import { useGetBusinessesQuery } from '../api/businessApi';
import { setCurrentBusiness } from '../store/authSlice';

/**
 * Hook to manage current business selection
 * Uses Redux state so all components share the same currentBusinessId
 */
export function useCurrentBusiness() {
  const dispatch = useDispatch();
  const { isAuthenticated, user, currentBusinessId } = useSelector(
    (state: RootState) => state.auth
  );
  const {
    data: businesses,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useGetBusinessesQuery(undefined, {
    skip: !isAuthenticated,
  });

  // Auto-select the first business when none is selected, or the selected one is gone (deleted)
  useEffect(() => {
    if (!businesses?.length || isFetching) return;
    if (businesses.some(b => b._id === currentBusinessId)) return;
    dispatch(setCurrentBusiness(businesses[0]._id));
  }, [businesses, isFetching, currentBusinessId, dispatch]);

  const selectBusiness = useCallback(
    (businessId: string) => {
      dispatch(setCurrentBusiness(businessId));
    },
    [dispatch]
  );

  const currentBusiness = businesses?.find(b => b._id === currentBusinessId);

  return {
    businesses: businesses || [],
    currentBusiness,
    currentBusinessId,
    selectBusiness,
    isLoading,
    isFetching,
    error,
    refetch,
    hasMultipleBusinesses: (businesses?.length || 0) > 1,
    userBusinessIds: user?.businessIds || [],
  };
}
