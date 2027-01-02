/**
 * @file The open page, once the role is known and only if it may be opened. An old link or
 * bookmark to another page goes Home and says why.
 */
import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ErrorMessage, Spinner, useToast } from '../components/ui';
import { useMyMembership } from '../hooks/useMyMembership';
import { useAccess } from './AccessContext';
import { mayOpen } from './pages';

export const NOT_YOURS = 'That page is not part of your role. Ask the owner if you need it.';

function GoHome() {
  const { show } = useToast();
  useEffect(() => show(NOT_YOURS, 'danger'), [show]);
  return <Navigate to="/" replace />;
}

export function RoleOutlet() {
  const { pathname } = useLocation();
  const { role, isLoading, error, refetch } = useMyMembership();
  const access = useAccess();
  const open = Boolean(access.role) && mayOpen(access, pathname);
  // A remembered role opens its pages at once, but never turns anyone away
  if (isLoading && !open) return <Spinner />;
  if (error && !open) return <ErrorMessage error={error} onRetry={refetch} />;
  if (role && !open) return <GoHome />;
  return <Outlet />;
}
