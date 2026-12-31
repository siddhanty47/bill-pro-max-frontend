/**
 * @file resetLink
 * @description The "Reset password" email link. Supabase sends the browser back to the app with the
 * result after the `#`, then signs the user in and clears it, so it is read once, before that. The
 * link may land on any page (the login page forwards signed-in users Home), so `openResetLink`
 * points the address at `/reset-password` before the router starts.
 *
 * An old "Confirm your email" link comes back with the same error. Those links ask for
 * `signupLinkTarget`, so its `signup=1` tells them apart and keeps them on the sign-in page.
 */

export const RESET_PATH = '/reset-password';

/** `valid`: signs the user in to set a password. `expired`: too old, or already used. */
export type ResetLink = 'valid' | 'expired' | null;

export function readResetLink(hash: string): ResetLink {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (params.get('error_code') === 'otp_expired') return 'expired';
  return params.get('type') === 'recovery' && params.get('access_token') ? 'valid' : null;
}

/** Where the "Confirm your email" link lands; Supabase adds the new session after the `#` */
export function signupLinkTarget(invitationToken?: string | null): string {
  const invitation = invitationToken ? `&invitation=${encodeURIComponent(invitationToken)}` : '';
  return `${window.location.origin}/login?signup=1${invitation}`;
}

let current: ResetLink = null;
let oldSignupLink = false;

/** Call once at startup, before the app renders. */
export function openResetLink(): void {
  current = readResetLink(window.location.hash);
  oldSignupLink =
    current === 'expired' && new URLSearchParams(window.location.search).has('signup');
  if (oldSignupLink) {
    current = null;
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  if (!current) return;
  // Supabase still reads a valid link's hash; an expired one has nothing left to say
  const hash = current === 'valid' ? window.location.hash : '';
  window.history.replaceState(null, '', `${RESET_PATH}${hash}`);
}

/** The link this tab was opened with */
export const resetLink = (): ResetLink => current;

/** This tab was opened with a sign-up link that is too old, or was already used */
export const signupLinkExpired = (): boolean => oldSignupLink;
