/**
 * @file The role a person had in a business the last time, so the app opens in the right shape
 * before the server answers. It only shapes the screen; the server decides on every request.
 */
import { accessOf, type Role } from './permissions';

export type Known = { role: Role; employeeId: string | null };

const key = (userId: string, businessId: string) => `bpm.role.${userId}.${businessId}`;

export function readLastRole(userId?: string, businessId?: string | null): Known | undefined {
  if (!userId || !businessId) return undefined;
  try {
    const saved = JSON.parse(localStorage.getItem(key(userId, businessId)) ?? 'null') as Known;
    // A role this version does not know could open nothing
    return saved && (saved.role === 'employee' || accessOf(saved.role).can('read', 'challan'))
      ? saved
      : undefined;
  } catch {
    return undefined;
  }
}

export function saveLastRole(userId: string, businessId: string, known: Known): void {
  try {
    localStorage.setItem(key(userId, businessId), JSON.stringify(known));
  } catch {
    /* storage blocked: the app waits for the server each time */
  }
}
