import { beforeEach, describe, expect, it, vi } from 'vitest';
import { supabase } from '../lib/supabase';
import {
  getSession,
  onAuthStateChange,
  resendConfirmation,
  resetPassword,
  signIn,
  signInWithGoogle,
  signInWithGoogleIdToken,
  signOut,
  signUp,
} from './authApi';

const auth = vi.mocked(supabase.auth, true);
const ok = (data: unknown = {}) => ({ data, error: null }) as never;
const fail = (message: string) => ({ data: {}, error: new Error(message) }) as never;

describe('authApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });
  const signupLink = `${window.location.origin}/login?signup=1`;

  it('signIn passes email and password and returns the data', async () => {
    auth.signInWithPassword.mockResolvedValue(ok({ session: 's' }));
    await expect(signIn('a@b.co', 'pw')).resolves.toEqual({ session: 's' });
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@b.co', password: 'pw' });
  });

  it('signIn throws the Supabase error', async () => {
    auth.signInWithPassword.mockResolvedValue(fail('Invalid login'));
    await expect(signIn('a@b.co', 'x')).rejects.toThrow('Invalid login');
  });

  it('signUp sends the name as metadata', async () => {
    auth.signUp.mockResolvedValue(ok({ user: 'u' }));
    await expect(signUp('a@b.co', 'pw', 'Asha', 'Patil')).resolves.toEqual({ user: 'u' });
    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'a@b.co',
      password: 'pw',
      options: {
        data: { firstName: 'Asha', lastName: 'Patil', full_name: 'Asha Patil' },
        emailRedirectTo: signupLink,
      },
    });
  });

  it('the sign-up links lead back to a waiting invitation', async () => {
    localStorage.setItem('invitation_token', 'tok');
    const emailRedirectTo = `${signupLink}&invitation=tok`;
    auth.signUp.mockResolvedValue(ok());
    await signUp('a@b.co', 'pw', 'Asha', 'Patil');
    expect(auth.signUp.mock.calls[0][0].options).toMatchObject({ emailRedirectTo });

    auth.resend.mockResolvedValue(ok());
    await resendConfirmation('a@b.co');
    expect(auth.resend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'a@b.co',
      options: { emailRedirectTo },
    });
  });

  it('signUp throws the Supabase error', async () => {
    auth.signUp.mockResolvedValue(fail('Taken'));
    await expect(signUp('a@b.co', 'pw', 'A', 'B')).rejects.toThrow('Taken');
  });

  it('signInWithGoogle redirects back to this origin', async () => {
    auth.signInWithOAuth.mockResolvedValue(ok());
    await signInWithGoogle();
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
  });

  it('signInWithGoogle throws the Supabase error', async () => {
    auth.signInWithOAuth.mockResolvedValue(fail('Provider off'));
    await expect(signInWithGoogle()).rejects.toThrow('Provider off');
  });

  it('signInWithGoogleIdToken sends the token and raw nonce', async () => {
    auth.signInWithIdToken.mockResolvedValue(ok());
    await signInWithGoogleIdToken('tok', 'nonce');
    expect(auth.signInWithIdToken).toHaveBeenCalledWith({
      provider: 'google',
      token: 'tok',
      nonce: 'nonce',
    });
  });

  it('signInWithGoogleIdToken throws the Supabase error', async () => {
    auth.signInWithIdToken.mockResolvedValue(fail('Nonces mismatch'));
    await expect(signInWithGoogleIdToken('tok', 'n')).rejects.toThrow('Nonces mismatch');
  });

  it('resetPassword sends the user back to the login page', async () => {
    auth.resetPasswordForEmail.mockResolvedValue(ok());
    await resetPassword('a@b.co');
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('a@b.co', {
      redirectTo: `${window.location.origin}/login`,
    });
  });

  it('resetPassword throws the Supabase error', async () => {
    auth.resetPasswordForEmail.mockResolvedValue(fail('Rate limited'));
    await expect(resetPassword('a@b.co')).rejects.toThrow('Rate limited');
  });

  it('signOut signs out and throws on error', async () => {
    auth.signOut.mockResolvedValue(ok());
    await signOut();
    expect(auth.signOut).toHaveBeenCalled();
    auth.signOut.mockResolvedValue(fail('Offline'));
    await expect(signOut()).rejects.toThrow('Offline');
  });

  it('getSession returns the session and throws on error', async () => {
    auth.getSession.mockResolvedValue(ok({ session: { access_token: 't' } }));
    await expect(getSession()).resolves.toEqual({ access_token: 't' });
    auth.getSession.mockResolvedValue(fail('Broken'));
    await expect(getSession()).rejects.toThrow('Broken');
  });

  it('onAuthStateChange subscribes the callback', () => {
    const cb = vi.fn();
    onAuthStateChange(cb);
    expect(auth.onAuthStateChange).toHaveBeenCalledWith(cb);
  });
});
