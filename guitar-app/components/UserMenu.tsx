'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import NotificationBell from './NotificationBell';

export function UserIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="8.5" r="4" />
      <path d="M3.5 20.5c1.6-4.3 5-6.5 8.5-6.5s6.9 2.2 8.5 6.5" />
    </svg>
  );
}

function GearIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

export default function UserMenu() {
  const { user, username, displayName, avatarUrl, signOut } = useAuth();

  if (!user) {
    const base: React.CSSProperties = {
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
      padding: '9px 12px', flex: '1 1 0', minWidth: 0,
      fontFamily: 'var(--font-cormorant, Georgia, serif)',
      fontSize: '0.76rem', letterSpacing: '0.14em', textTransform: 'uppercase',
      textDecoration: 'none', whiteSpace: 'nowrap',
    };
    return (
      <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
        <Link href="/login" style={{
          ...base,
          border: '1px solid var(--gold-border-mid)',
          background: 'transparent', color: 'var(--cream-soft)',
        }}>
          <UserIcon size={15} />
          Sign In
        </Link>
        <Link href="/register" style={{
          ...base,
          border: '1px solid var(--gold-border-mid)',
          background: 'linear-gradient(135deg, rgba(var(--accent-rgb),0.16), rgba(var(--accent-rgb),0.04))',
          color: 'var(--gold-bright)', fontWeight: 600,
        }}>
          Sign Up
        </Link>
      </div>
    );
  }

  const name = displayName ?? user.email ?? 'Account';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' }}>
      {/* Who is signed in — playlists/favorites are per account, so make it visible. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
        <Link
          href="/settings"
          title="Settings — change your picture"
          aria-label="Settings"
          style={{
            width: '40px', height: '40px', borderRadius: '50%', flex: '0 0 auto',
            border: '1px solid var(--gold-border-mid)',
            background: avatarUrl
              ? `center/cover no-repeat url(${avatarUrl})`
              : 'linear-gradient(135deg, rgba(var(--accent-rgb),0.145), rgba(var(--accent-rgb),0.025))',
            color: 'var(--gold-bright)',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {!avatarUrl && <UserIcon size={19} />}
        </Link>
        <div style={{ minWidth: 0, fontFamily: 'var(--font-cormorant, Georgia, serif)' }}>
          <div style={{
            fontSize: '0.58rem', letterSpacing: '0.3em', textTransform: 'uppercase',
            color: 'var(--gold-dim)',
          }}>
            Signed in as
          </div>
          {username ? (
            <Link
              href={`/u/${encodeURIComponent(username)}`}
              title="View your profile"
              style={{
                display: 'block', fontSize: '0.95rem', fontWeight: 700,
                color: 'var(--gold-bright)', textDecoration: 'none',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}
            >
              {name}
            </Link>
          ) : (
            <div style={{
              fontSize: '0.95rem', fontWeight: 700, color: 'var(--gold-bright)',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              {name}
            </div>
          )}
          {user.email && (
            <div title={user.email} style={{
              fontSize: '0.74rem', color: 'var(--cream-muted)',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              {user.email}
            </div>
          )}
        </div>
      </div>

      <div className="user-menu" style={{
        display: 'flex', alignItems: 'center', gap: '8px',
        fontFamily: 'var(--font-cormorant, Georgia, serif)', fontSize: '0.74rem',
        letterSpacing: '0.14em', textTransform: 'uppercase',
      }}>
        <NotificationBell />

        <Link
          href="/settings"
          title="Settings"
          style={{
            flex: '1 1 auto', minWidth: 0,
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
            padding: '7px 10px',
            border: '1px solid var(--gold-border-mid)',
            background: 'rgba(var(--accent-rgb),0.06)',
            color: 'var(--gold-bright)', textDecoration: 'none', fontWeight: 600,
          }}
        >
          <GearIcon size={15} /> Settings
        </Link>

        <button
          onClick={signOut}
          title="Sign out"
          aria-label="Sign out"
          className="um-signout"
          style={{
            padding: '7px 12px', cursor: 'pointer', flex: '0 0 auto',
            border: '1px solid var(--gold-border-mid)',
            background: 'rgba(224,72,72,0.08)',
            color: 'var(--red-tuning)',
            fontFamily: 'inherit', fontSize: 'inherit', letterSpacing: 'inherit', textTransform: 'inherit',
            display: 'inline-flex', alignItems: 'center', gap: '6px',
            fontWeight: 600,
          }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
        </button>
      </div>
    </div>
  );
}
