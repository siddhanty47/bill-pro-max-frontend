/**
 * @file The home route: the dashboard, except for the `employee` role, whose home is their own
 * attendance (they can open nothing else).
 */
import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useMyMembership } from '../../hooks/useMyMembership';
import { Spinner } from '../ui';

export function EmployeeHome({ children }: { children: ReactNode }) {
  const { role, isLoading } = useMyMembership();
  if (isLoading) return <Spinner />;
  if (role === 'employee') return <Navigate to="/my-attendance" replace />;
  return <>{children}</>;
}
