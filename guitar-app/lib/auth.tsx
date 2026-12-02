'use client';

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { clearSongsCache } from './storage';
import { isThemePref, readThemePref, setThemePref, useSystemThemeFollower, type ThemePref } from './theme';

interface AuthCtx {
  user: User | null;
  session: Session | null;
  username: string | null;
  /** Public name from profiles.display_name (falls back to username). */
  displayName: string | null;
  avatarUrl: string | null;
  loading: boolean;
  signOut: () => Promise<void>;
  setAvatar: (dataUrl: string | null) => Promise<void>;
  setDisplayName: (name: string) => Promise<void>;
  changePassword: (current: string, next: string) => Promise<void>;
  setTheme: (pref: ThemePref) => Promise<void>;
}

const Ctx = createContext<AuthCtx>({
  user: null, session: null, username: null, displayName: null, avatarUrl: null, loading: true,
  signOut: async () => {},
  setAvatar: async () => {},
  setDisplayName: async () => {},
  changePassword: async () => {},
  setTheme: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileName, setProfileName] = useState<string | null>(null);

  useSystemThemeFollower();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((evt, s) => {
      // Song list is RLS-scoped per user — drop the cache when identity changes.
      if (evt === 'SIGNED_IN' || evt === 'SIGNED_OUT') clearSongsCache();
      setSession(s);
    });
    return () => { sub.subscription.unsubscribe(); };
  }, []);

  const user = session?.user ?? null;
  const uid = user?.id ?? null;
  const username = (user?.user_metadata?.username as string | undefined) ?? null;
  const avatarUrl = (user?.user_metadata?.avatar_url as string | undefined) ?? null;
  const accountTheme = user?.user_metadata?.theme as unknown;

  // Display name lives in the public profiles table.
  useEffect(() => {
    if (!uid) { setProfileName(null); return; }
    let alive = true;
    supabase.from('profiles').select('display_name').eq('id', uid).maybeSingle()
      .then(({ data }) => { if (alive) setProfileName((data?.display_name as string | null) ?? null); });
    return () => { alive = false; };
  }, [uid]);

  // A theme saved on the account wins over this device's, so it follows you.
  useEffect(() => {
    if (isThemePref(accountTheme) && accountTheme !== readThemePref()) setThemePref(accountTheme);
  }, [accountTheme]);

  const signOut = async () => { await supabase.auth.signOut(); };

  const updateMetadata = async (data: Record<string, unknown>) => {
    const { data: res, error } = await supabase.auth.updateUser({ data });
    if (error) throw error;
    if (res.user) setSession((s) => (s ? { ...s, user: res.user! } : s));
  };

  const setAvatar = (dataUrl: string | null) => updateMetadata({ avatar_url: dataUrl });

  const setDisplayName = async (name: string) => {
    if (!uid) throw new Error('Not signed in');
    const trimmed = name.trim();
    if (!trimmed) throw new Error('Display name cannot be empty.');
    if (trimmed.length > 40) throw new Error('Display name must be 40 characters or fewer.');
    const { error } = await supabase.from('profiles').update({ display_name: trimmed }).eq('id', uid);
    if (error) throw new Error(error.message);
    setProfileName(trimmed);
  };

  const changePassword = async (current: string, next: string) => {
    const email = user?.email;
    if (!email) throw new Error('Not signed in');
    // Supabase doesn't ask for the old password, so check it ourselves first.
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password: current });
    if (authError) throw new Error('Your current password is incorrect.');
    const { error } = await supabase.auth.updateUser({ password: next });
    if (error) throw new Error(error.message);
  };

  const setTheme = async (pref: ThemePref) => {
    setThemePref(pref); // instant, even if the account save fails or you're signed out
    if (uid) await updateMetadata({ theme: pref });
  };

  return (
    <Ctx.Provider value={{
      user, session, username,
      displayName: profileName ?? username,
      avatarUrl, loading,
      signOut, setAvatar, setDisplayName, changePassword, setTheme,
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() { return useContext(Ctx); }
