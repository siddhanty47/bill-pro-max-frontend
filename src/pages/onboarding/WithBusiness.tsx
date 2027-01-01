import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { AppLoading } from '../../components/AppLoading';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import type { Business } from '../../types';

/** A setup step after the first: it changes the open business, so without one setup starts over. */
export function WithBusiness({ children }: { children: (business: Business) => ReactNode }) {
  const { currentBusiness, businesses, isFetching } = useCurrentBusiness();
  if (currentBusiness) return <>{children(currentBusiness)}</>;
  // Just created or still loading: the list has it in a moment
  if (isFetching || businesses.length > 0) return <AppLoading />;
  return <Navigate to="/welcome" replace />;
}
