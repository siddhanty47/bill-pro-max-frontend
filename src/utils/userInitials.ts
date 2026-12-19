import type { User } from '../types';

/** Initials for the account avatar: first + last name, else the name's words, else the email. */
export function userInitials(
  user: Pick<User, 'firstName' | 'lastName' | 'name' | 'email'> | Partial<User> | null | undefined
): string {
  if (user?.firstName && user?.lastName) {
    return `${user.firstName[0]}${user.lastName[0]}`.toUpperCase();
  }
  if (user?.name?.trim()) {
    const parts = user.name.trim().split(/\s+/);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return parts[0][0].toUpperCase();
  }
  if (user?.email) return user.email[0].toUpperCase();
  return '?';
}
