// Server-safe theme constants (no React) — imported by app/layout.tsx.
// The client-side logic lives in lib/theme.ts.

export type ThemePref = 'light' | 'dark' | 'sepia' | 'system';
export const THEME_PREFS: ThemePref[] = ['light', 'dark', 'sepia', 'system'];
export const THEME_STORAGE_KEY = 'songcord-theme';

/** Runs in <head> before first paint so there is no flash of the wrong theme.
 *  Must stay in sync with resolveTheme() in lib/theme.ts. */
export const THEME_INIT_SCRIPT = `(function(){try{var p=localStorage.getItem('${THEME_STORAGE_KEY}')||'light';var t=p==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):p;if(t!=='light'&&t!=='dark'&&t!=='sepia')t='light';document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`;
