import { useMyMembership } from './useMyMembership';

/** Importing a file adds many records: owners and managers only, as in the backend */
export function useCanImport(): boolean {
  const { role } = useMyMembership();
  return role === 'owner' || role === 'manager';
}
