'use client';

import { useEffect, useRef, useState } from 'react';
import AuthRequired from '@/components/AuthRequired';
import { UserIcon } from '@/components/UserMenu';
import { useAuth } from '@/lib/auth';
import { useThemePref, type ThemePref } from '@/lib/theme';

// ── Helpers ─────────────────────────────────────────────────────────────────
async function fileToResizedDataUrl(file: File, max = 192): Promise<string> {
  const bitmap = await createImageBitmap(file);
  // Centre-crop to a square so the round avatar isn't squashed.
  const side = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - side) / 2;
  const sy = (bitmap.height - side) / 2;
  const out = Math.min(max, side);
  const canvas = document.createElement('canvas');
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, out, out);
  return canvas.toDataURL('image/jpeg', 0.85);
}

type Notice = { kind: 'ok' | 'error'; text: string } | null;

const THEMES: { value: ThemePref; label: string; desc: string; swatch: [string, string, string] }[] = [
  { value: 'light',  label: 'Light',        desc: 'Bright and clean',          swatch: ['#f2f7f6', '#ffffff', '#0d9488'] },
  { value: 'dark',   label: 'Dark',         desc: 'Easy on the eyes at night', swatch: ['#0e1618', '#192729', '#2dd4bf'] },
  { value: 'sepia',  label: 'Sepia',        desc: 'Warm paper for long reads', swatch: ['#f4ecdd', '#fdf8ef', '#a0612a'] },
  { value: 'system', label: 'Match device', desc: 'Light or dark, like your phone/PC', swatch: ['#f2f7f6', '#0e1618', '#0d9488'] },
];

// ── Page ────────────────────────────────────────────────────────────────────
export default function SettingsPage() {
  return (
    <main style={{ minHeight: '100vh' }}>
      <div style={{ maxWidth: '720px', margin: '0 auto', padding: 'clamp(20px, 4vw, 44px) clamp(14px, 3vw, 32px) 80px' }}>
        <div style={eyebrow}>Account</div>
        <h1 style={{
          fontSize: 'clamp(1.6rem, 3.4vw, 2.2rem)', color: 'var(--gold-bright)',
          margin: '0 0 24px', letterSpacing: '0.02em',
        }}>
          Settings
        </h1>
        <AuthRequired feature="Settings">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <ProfileSection />
            <ThemeSection />
            <PasswordSection />
          </div>
        </AuthRequired>
      </div>
    </main>
  );
}

// ── Profile: picture + display name ─────────────────────────────────────────
function ProfileSection() {
  const { user, username, displayName, avatarUrl, setAvatar, setDisplayName } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(displayName ?? '');
  const [savingName, setSavingName] = useState(false);
  const [busyAvatar, setBusyAvatar] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  // Fill the field once the profile name has loaded.
  const loadedName = useRef(false);
  useEffect(() => {
    if (!loadedName.current && displayName) { setName(displayName); loadedName.current = true; }
  }, [displayName]);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setNotice({ kind: 'error', text: 'Please choose an image file.' }); return; }
    setBusyAvatar(true); setNotice(null);
    try {
      await setAvatar(await fileToResizedDataUrl(file, 192));
      setNotice({ kind: 'ok', text: 'Picture updated.' });
    } catch {
      setNotice({ kind: 'error', text: 'Could not update the picture. Please try again.' });
    } finally {
      setBusyAvatar(false);
    }
  };

  const removeAvatar = async () => {
    setBusyAvatar(true); setNotice(null);
    try {
      await setAvatar(null);
      setNotice({ kind: 'ok', text: 'Picture removed.' });
    } catch {
      setNotice({ kind: 'error', text: 'Could not remove the picture.' });
    } finally {
      setBusyAvatar(false);
    }
  };

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingName(true); setNotice(null);
    try {
      await setDisplayName(name);
      setNotice({ kind: 'ok', text: 'Display name saved.' });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Could not save the name.' });
    } finally {
      setSavingName(false);
    }
  };

  const nameChanged = name.trim() !== (displayName ?? '') && name.trim().length > 0;

  return (
    <Section title="Profile" hint="Your picture and the name other members see.">
      <div style={{ display: 'flex', alignItems: 'center', gap: '18px', flexWrap: 'wrap', marginBottom: '22px' }}>
        <div style={{
          width: '84px', height: '84px', borderRadius: '50%', flex: '0 0 auto',
          border: '1px solid var(--gold-border-mid)',
          background: avatarUrl
            ? `center/cover no-repeat url(${avatarUrl})`
            : 'linear-gradient(135deg, rgba(var(--accent-rgb),0.16), rgba(var(--accent-rgb),0.03))',
          color: 'var(--gold-bright)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          opacity: busyAvatar ? 0.6 : 1,
        }}>
          {!avatarUrl && <UserIcon size={36} />}
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => fileRef.current?.click()} disabled={busyAvatar} style={primaryBtn}>
            {busyAvatar ? 'Saving…' : avatarUrl ? 'Change picture' : 'Add picture'}
          </button>
          {avatarUrl && (
            <button type="button" onClick={removeAvatar} disabled={busyAvatar} style={ghostBtn}>
              Remove
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" onChange={onFile} style={{ display: 'none' }} />
        </div>
      </div>

      <form onSubmit={saveName} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <label htmlFor="display-name" style={labelStyle}>Display name</label>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <input
            id="display-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            placeholder="How your name appears"
            style={{ ...inputStyle, flex: '1 1 220px' }}
          />
          <button type="submit" disabled={savingName || !nameChanged} style={{ ...primaryBtn, opacity: savingName || !nameChanged ? 0.5 : 1 }}>
            {savingName ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>

      <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 16px', margin: '20px 0 0', fontSize: '0.88rem' }}>
        <dt style={{ color: 'var(--cream-muted)' }}>Username</dt>
        <dd style={{ margin: 0, color: 'var(--cream)', overflowWrap: 'anywhere' }}>@{username ?? '—'}</dd>
        <dt style={{ color: 'var(--cream-muted)' }}>Email</dt>
        <dd style={{ margin: 0, color: 'var(--cream)', overflowWrap: 'anywhere' }}>{user?.email ?? '—'}</dd>
      </dl>

      <NoticeLine notice={notice} />
    </Section>
  );
}

// ── Appearance ──────────────────────────────────────────────────────────────
function ThemeSection() {
  const { setTheme } = useAuth();
  const current = useThemePref();
  const [notice, setNotice] = useState<Notice>(null);

  const choose = async (pref: ThemePref) => {
    setNotice(null);
    try {
      await setTheme(pref);
    } catch {
      setNotice({ kind: 'error', text: 'Theme applied here, but could not be saved to your account.' });
    }
  };

  return (
    <Section title="Appearance" hint="Saved to your account, so it follows you to every device.">
      <div role="radiogroup" aria-label="Theme" style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '10px',
      }}>
        {THEMES.map((t) => {
          const active = current === t.value;
          return (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => choose(t.value)}
              style={{
                textAlign: 'left', cursor: 'pointer', padding: '10px',
                border: active ? '2px solid var(--gold)' : '1px solid var(--gold-border)',
                margin: active ? 0 : '1px',
                background: active ? 'rgba(var(--accent-rgb),0.08)' : 'var(--bg-surface)',
                color: 'var(--cream)', fontFamily: 'inherit',
              }}
            >
              <span style={{
                display: 'flex', height: '46px', marginBottom: '8px', borderRadius: '6px', overflow: 'hidden',
                border: '1px solid rgba(0,0,0,0.12)',
              }}>
                {t.value === 'system' ? (
                  <>
                    <span style={{ flex: 1, background: t.swatch[0], display: 'flex', alignItems: 'flex-end', padding: '6px' }}>
                      <span style={{ width: '60%', height: '8px', borderRadius: '3px', background: t.swatch[2] }} />
                    </span>
                    <span style={{ flex: 1, background: t.swatch[1], display: 'flex', alignItems: 'flex-end', padding: '6px' }}>
                      <span style={{ width: '60%', height: '8px', borderRadius: '3px', background: '#2dd4bf' }} />
                    </span>
                  </>
                ) : (
                  <span style={{ flex: 1, background: t.swatch[0], padding: '7px', display: 'flex', gap: '5px', alignItems: 'stretch' }}>
                    <span style={{ flex: 1, background: t.swatch[1], borderRadius: '3px' }} />
                    <span style={{ width: '14px', background: t.swatch[2], borderRadius: '3px' }} />
                  </span>
                )}
              </span>
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                <span style={{ fontWeight: 700, fontSize: '0.92rem', color: active ? 'var(--gold-bright)' : 'var(--cream)' }}>{t.label}</span>
                {active && <span aria-hidden="true" style={{ color: 'var(--gold)' }}>✓</span>}
              </span>
              <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--cream-muted)', marginTop: '2px' }}>{t.desc}</span>
            </button>
          );
        })}
      </div>
      <NoticeLine notice={notice} />
    </Section>
  );
}

// ── Password ────────────────────────────────────────────────────────────────
function PasswordSection() {
  const { changePassword } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (next.length < 6) { setNotice({ kind: 'error', text: 'The new password must be at least 6 characters.' }); return; }
    if (next !== repeat) { setNotice({ kind: 'error', text: 'The new passwords do not match.' }); return; }
    if (next === current) { setNotice({ kind: 'error', text: 'The new password is the same as the current one.' }); return; }
    setSaving(true);
    try {
      await changePassword(current, next);
      setCurrent(''); setNext(''); setRepeat('');
      setNotice({ kind: 'ok', text: 'Password changed.' });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Could not change the password.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Section title="Password" hint="Enter your current password, then the new one twice.">
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '380px' }}>
        <div>
          <label htmlFor="pw-current" style={labelStyle}>Current password</label>
          <input id="pw-current" type="password" autoComplete="current-password" required
            value={current} onChange={(e) => setCurrent(e.target.value)} style={inputStyle} />
        </div>
        <div>
          <label htmlFor="pw-new" style={labelStyle}>New password</label>
          <input id="pw-new" type="password" autoComplete="new-password" required minLength={6}
            value={next} onChange={(e) => setNext(e.target.value)} style={inputStyle} />
        </div>
        <div>
          <label htmlFor="pw-repeat" style={labelStyle}>Repeat new password</label>
          <input id="pw-repeat" type="password" autoComplete="new-password" required minLength={6}
            value={repeat} onChange={(e) => setRepeat(e.target.value)} style={inputStyle} />
        </div>
        <div>
          <button type="submit" disabled={saving} style={{ ...primaryBtn, opacity: saving ? 0.6 : 1 }}>
            {saving ? 'Saving…' : 'Change password'}
          </button>
        </div>
      </form>
      <NoticeLine notice={notice} />
    </Section>
  );
}

// ── Building blocks ─────────────────────────────────────────────────────────
function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section style={{
      background: 'var(--bg-surface)', border: '1px solid var(--gold-border)',
      borderRadius: '10px', padding: 'clamp(16px, 3vw, 24px)',
    }}>
      <h2 style={{ fontSize: '1.1rem', margin: 0, color: 'var(--cream)' }}>{title}</h2>
      {hint && <p style={{ margin: '4px 0 18px', fontSize: '0.85rem', color: 'var(--cream-muted)' }}>{hint}</p>}
      {children}
    </section>
  );
}

function NoticeLine({ notice }: { notice: Notice }) {
  if (!notice) return null;
  const ok = notice.kind === 'ok';
  return (
    <div role="status" style={{
      marginTop: '14px', padding: '9px 12px', fontSize: '0.88rem', borderRadius: '6px',
      border: `1px solid ${ok ? 'rgba(var(--accent-rgb),0.35)' : 'rgba(224,72,72,0.4)'}`,
      background: ok ? 'rgba(var(--accent-rgb),0.08)' : 'rgba(224,72,72,0.07)',
      color: ok ? 'var(--gold-bright)' : 'var(--red-tuning)',
    }}>
      {notice.text}
    </div>
  );
}

const eyebrow: React.CSSProperties = {
  fontSize: '0.6rem', letterSpacing: '0.45em', textTransform: 'uppercase',
  color: 'var(--gold-dim)', marginBottom: '6px',
};

const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: '0.62rem', letterSpacing: '0.3em', textTransform: 'uppercase',
  color: 'var(--gold-dim)', marginBottom: '6px',
};

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '11px 14px', boxSizing: 'border-box',
  fontFamily: 'inherit', fontSize: '1rem',
  background: 'var(--bg-input)', border: '1px solid var(--gold-border-mid)',
  color: 'var(--cream)', outline: 'none',
};

const primaryBtn: React.CSSProperties = {
  padding: '10px 18px', cursor: 'pointer',
  fontFamily: 'inherit', fontSize: '0.8rem', fontWeight: 600,
  letterSpacing: '0.16em', textTransform: 'uppercase',
  border: '1px solid var(--gold-border-mid)',
  background: 'linear-gradient(135deg, rgba(var(--accent-rgb),0.18), rgba(var(--accent-rgb),0.05))',
  color: 'var(--gold-bright)',
};

const ghostBtn: React.CSSProperties = {
  ...primaryBtn,
  background: 'transparent', color: 'var(--cream-muted)',
  border: '1px solid var(--gold-border)',
};
