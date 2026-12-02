'use client';

import { useCallback, useEffect, useState } from 'react';
import { THEME_PREFS, THEME_STORAGE_KEY, type ThemePref } from './themeScript';

// Colour theme. The choice lives in localStorage (instant, per device) and is
// mirrored to the account (user_metadata.theme, see lib/auth.tsx) so it
// follows you to other devices. The CSS for each theme is in app/globals.css;
// the no-flash <head> script is in lib/themeScript.ts.

export type { ThemePref };

export const isThemePref = (v: unknown): v is ThemePref =>
  typeof v === 'string' && (THEME_PREFS as string[]).includes(v);

function resolveTheme(pref: ThemePref): 'light' | 'dark' | 'sepia' {
  if (pref !== 'system') return pref;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function readThemePref(): ThemePref {
  try {
    const v = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePref(v) ? v : 'light';
  } catch { return 'light'; }
}

export function applyTheme(pref: ThemePref) {
  document.documentElement.setAttribute('data-theme', resolveTheme(pref));
}

const listeners = new Set<(p: ThemePref) => void>();

/** Save + apply locally (and tell every useThemePref hook). */
export function setThemePref(pref: ThemePref) {
  try { window.localStorage.setItem(THEME_STORAGE_KEY, pref); } catch { /* private mode */ }
  applyTheme(pref);
  listeners.forEach((l) => l(pref));
}

export function useThemePref(): ThemePref {
  const [pref, setPref] = useState<ThemePref>('light');
  useEffect(() => {
    setPref(readThemePref());
    listeners.add(setPref);
    return () => { listeners.delete(setPref); };
  }, []);
  return pref;
}

/** Keeps "Match device" live when the OS switches between light and dark. */
export function useSystemThemeFollower() {
  const follow = useCallback(() => {
    if (readThemePref() === 'system') applyTheme('system');
  }, []);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', follow);
    return () => mq.removeEventListener('change', follow);
  }, [follow]);
}
