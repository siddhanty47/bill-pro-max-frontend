/**
 * @file Theme hooks
 * `useTheme` reads the preference (the signed-in user's saved one, else this browser's) and
 * saves a new one to the account, this browser and the store. `useApplyTheme` (mounted once in
 * App) keeps `<html data-theme>` in step, following the device while the preference is `system`.
 */
import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '../store';
import { setUser } from '../store/authSlice';
import { useUpdatePreferencesMutation } from '../api/preferencesApi';
import {
  THEME_KEY,
  applyTheme,
  isThemePreference,
  readStoredPreference,
  resolveTheme,
  storePreference,
  type ThemePreference,
} from './theme';

export function useTheme(): {
  preference: ThemePreference;
  setPreference: (pref: ThemePreference) => void;
} {
  const dispatch = useDispatch();
  const user = useSelector((s: RootState) => s.auth.user);
  const [local, setLocal] = useState<ThemePreference>(readStoredPreference);
  const [save] = useUpdatePreferencesMutation();

  const preference = isThemePreference(user?.theme) ? user.theme : local;

  const setPreference = useCallback(
    (pref: ThemePreference) => {
      setLocal(pref);
      storePreference(pref);
      if (user) {
        dispatch(setUser({ ...user, theme: pref }));
        // The theme already changed here; a failed save only means another device keeps the old one.
        save({ theme: pref })
          .unwrap()
          .catch(() => undefined);
      }
    },
    [dispatch, save, user]
  );

  // Follow a change made in another document of the app (the AI-mode frame has its own store and
  // no account menu; also other tabs). `storage` never fires in the document that wrote it.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== THEME_KEY || !isThemePreference(e.newValue)) return;
      setLocal(e.newValue);
      if (user && user.theme !== e.newValue) dispatch(setUser({ ...user, theme: e.newValue }));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [dispatch, user]);

  return { preference, setPreference };
}

export function useApplyTheme(): void {
  const { preference } = useTheme();

  useEffect(() => {
    storePreference(preference);
    const apply = () => applyTheme(resolveTheme(preference));
    apply();
    if (preference !== 'system' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: light)');
    media.addEventListener?.('change', apply);
    return () => media.removeEventListener?.('change', apply);
  }, [preference]);
}
