/**
 * @file Loads the signed-in user from the backend, which creates the record on a first sign-in.
 */
import type { Dispatch } from '@reduxjs/toolkit';
import { setSyncFailed, setUser } from '../store/authSlice';
import type { User } from '../types';

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

async function fetchUser(token: string): Promise<User | null> {
  try {
    const res = await fetch(`${API_BASE}/auth/sync`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    return res.ok ? ((await res.json()).data?.user ?? null) : null;
  } catch {
    return null;
  }
}

let running: { token: string; user: Promise<User | null> } | null = null;

/**
 * Puts the user in the auth slice, or marks the sync as failed. Opening the app and the sign-in
 * event both ask at the same moment, so requests for one token share one answer.
 */
export async function syncUser(dispatch: Dispatch, token: string): Promise<boolean> {
  if (running?.token !== token) running = { token, user: fetchUser(token) };
  const mine = running;
  const user = await mine.user;
  if (running === mine) running = null;
  dispatch(user ? setUser(user) : setSyncFailed());
  return !!user;
}
