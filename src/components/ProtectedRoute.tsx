/**
 * @file Protected route component - requires authentication.
 * Redirects unauthenticated users to the login page. A signed-in user whose account never loaded
 * gets a way to try again instead of an app without data.
 */
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { AppLoading } from './AppLoading';
import { AccountNotLoaded } from './auth/AccountNotLoaded';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, isAuthenticated, isLoading, syncFailed } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <AppLoading />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!user && syncFailed) {
    return <AccountNotLoaded />;
  }

  return <>{children}</>;
}
