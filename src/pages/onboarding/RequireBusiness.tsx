/**
 * @file Around the app's pages: someone with no business is sent to the setup screens, and someone
 * who just joined one sees its welcome first. Profile stays open (a deleted business is restored
 * there).
 */
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useGetSetupQuery } from '../../api/setupApi';
import { AppLoading } from '../../components/AppLoading';
import { isEmbedded } from '../../lib/embed';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';

export function RequireBusiness({ children }: { children: ReactNode }) {
  const { pathname, key } = useLocation();
  const { businesses, currentBusinessId, isLoading, isFetching, error } = useCurrentBusiness();
  // `currentData`: after switching, the last business's welcome must not show
  const { currentData: setup } = useGetSetupQuery(currentBusinessId ?? '', {
    skip: !currentBusinessId || businesses.length === 0,
  });
  if (pathname === '/profile' || isEmbedded()) return <>{children}</>;
  // `key` on both redirects: the sign-in page moves to Home at the same moment. A redirect runs once
  // per mount, so without a new one for that move the page stayed blank.
  if (setup?.welcome) return <Navigate key={key} to="/welcome/team" replace />;
  if (businesses.length > 0 || error) return <>{children}</>;
  // Just joined or added one: wait for the new list rather than start the setup
  if (isLoading || isFetching) return <AppLoading />;
  return <Navigate key={key} to="/welcome" replace />;
}
