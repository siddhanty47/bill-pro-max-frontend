/**
 * The role a component test runs as. `renderWithProviders` gives it to `useAccess()`; `setup.ts`
 * puts it back to owner after every test. Tests of the whole shell mock `GET /members/me` instead.
 */
import type { Role } from '../access/permissions';

let role: Role = 'owner';

export const actAs = (next: string): void => {
  role = next as Role;
};
export const testRole = (): Role => role;
