/**
 * @file Auth API using Supabase Auth
 */

import { signupLinkTarget } from '../lib/resetLink';
import { supabase } from '../lib/supabase';

/** The link may open in another browser, so it carries a waiting invitation itself */
const confirmationLink = () => signupLinkTarget(localStorage.getItem('invitation_token'));

/**
 * Sign in with email and password
 */
export async function signIn(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

/**
 * Sign up with email, password, and user metadata
 */
export async function signUp(email: string, password: string, firstName: string, lastName: string) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        firstName,
        lastName,
        full_name: `${firstName} ${lastName}`.trim(),
      },
      emailRedirectTo: confirmationLink(),
    },
  });
  if (error) throw error;
  return data;
}

/**
 * Send the sign-up confirmation email again
 */
export async function resendConfirmation(email: string) {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: confirmationLink() },
  });
  if (error) throw error;
}

/**
 * Sign in with Google OAuth (redirect-based)
 */
export async function signInWithGoogle() {
  // Store invitation token before redirect if present
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
    },
  });
  if (error) throw error;
}

/**
 * Sign in with a Google ID token from Google One Tap on the landing page
 * (billpromax.com). `nonce` is the raw nonce whose SHA-256 the token carries.
 */
export async function signInWithGoogleIdToken(token: string, nonce: string) {
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token, nonce });
  if (error) throw error;
}

/**
 * Send password reset email. The link opens `/reset-password` wherever it lands (`lib/resetLink`).
 */
export async function resetPassword(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/login`,
  });
  if (error) throw error;
}

/**
 * Set the signed-in user's password (also adds one to a Google-only login)
 */
export async function updatePassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

/**
 * Sign out
 */
export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

/**
 * Get the current session
 */
export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

/**
 * Listen for auth state changes
 */
export function onAuthStateChange(callback: (event: string, session: unknown) => void) {
  return supabase.auth.onAuthStateChange(
    callback as Parameters<typeof supabase.auth.onAuthStateChange>[0]
  );
}
