/**
 * @file resetLink
 * @description The "Reset password" email link. Supabase sends the browser back to the app with the
 * result after the `#`, then signs the user in and clears it, so it is read once, before that. The
 * link may land on any page (the login page forwards signed-in users Home), so `openResetLink`
 * points the address at `/reset-password` before the router starts.
 */

export const RESET_PATH = '/reset-password';

/** `valid`: signs the user in to set a password. `expired`: too old, or already used. */
export type ResetLink = 'valid' | 'expired' | null;

export function readResetLink(hash: string): ResetLink {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (params.get('error_code') === 'otp_expired') return 'expired';
  return params.get('type') === 'recovery' && params.get('access_token') ? 'valid' : null;
}

let current: ResetLink = null;

/** Call once at startup, before the app renders. */
export function openResetLink(): void {
  current = readResetLink(window.location.hash);
  if (!current) return;
  // Supabase still reads a valid link's hash; an expired one has nothing left to say
  const hash = current === 'valid' ? window.location.hash : '';
  window.history.replaceState(null, '', `${RESET_PATH}${hash}`);
}

/** The link this tab was opened with */
export const resetLink = (): ResetLink => current;
