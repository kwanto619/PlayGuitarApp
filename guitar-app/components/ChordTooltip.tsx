'use client';

import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import ChordDiagram from './ChordDiagram';
import { resolveChord, CHORD_TOKEN } from '@/lib/chordResolve';

interface TooltipPos {
  top: number;
  left: number;
}

interface ChordTooltipProps {
  name: string;
  children: React.ReactNode;
}

export default function ChordTooltip({ name, children }: ChordTooltipProps) {
  const [pos, setPos]       = useState<TooltipPos | null>(null);
  const [isTouch, setIsTouch] = useState(false);
  const triggerRef          = useRef<HTMLSpanElement>(null);
  const resolved = resolveChord(name);

  // Detect touch-primary devices once on mount
  useEffect(() => {
    setIsTouch(window.matchMedia('(hover: none) and (pointer: coarse)').matches);
  }, []);

  // Close tooltip on scroll / resize. Browsers do not reliably fire
  // mouseleave on programmatic or auto-scroll, which left ghost popups
  // stacked when triggers scrolled under the cursor.
  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [pos]);

  // On touch: close when tapping outside the trigger
  useEffect(() => {
    if (!isTouch || !pos) return;
    const handleOutside = (e: TouchEvent) => {
      if (triggerRef.current && !triggerRef.current.contains(e.target as Node)) {
        setPos(null);
      }
    };
    document.addEventListener('touchstart', handleOutside);
    return () => document.removeEventListener('touchstart', handleOutside);
  }, [isTouch, pos]);

  if (!resolved) return <>{children}</>;
  const { chord, display, bass } = resolved;

  const getPos = () => {
    if (!triggerRef.current) return;
    const r = triggerRef.current.getBoundingClientRect();
    setPos({ top: r.top, left: r.left + r.width / 2 });
  };

  const handleEnter = () => { if (!isTouch) getPos(); };
  const handleLeave = () => { if (!isTouch) setPos(null); };
  const handleClick = (e: React.MouseEvent) => {
    if (!isTouch) return;
    e.stopPropagation();
    if (pos) { setPos(null); } else { getPos(); }
  };

  // Tooltip dimensions — clamped to viewport width
  const TOOLTIP_W = Math.min(200, (typeof window !== 'undefined' ? window.innerWidth : 400) - 24);
  const TOOLTIP_H = 270;
  const GAP = 10;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 400;

  const tooltipStyle: React.CSSProperties | null = pos
    ? {
        position: 'fixed',
        top: pos.top - TOOLTIP_H - GAP > 0
          ? pos.top - TOOLTIP_H - GAP
          : pos.top + GAP + 24,
        left: Math.min(
          Math.max(pos.left - TOOLTIP_W / 2, 8),
          vw - TOOLTIP_W - 8,
        ),
        width: TOOLTIP_W,
        zIndex: 10000,
        pointerEvents: 'none',
      }
    : null;

  const arrowAbove = pos ? pos.top - TOOLTIP_H - GAP > 0 : true;

  return (
    <>
      <span
        ref={triggerRef}
        style={{ display: 'inline' }}
        onMouseEnter={handleEnter}
        onMouseLeave={handleLeave}
        onClick={handleClick}
      >
        {children}
      </span>

      {pos && tooltipStyle && createPortal(
        <div style={tooltipStyle}>
          {/* Panel */}
          <div style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--gold-border-mid)',
            padding: '12px 14px 10px',
            boxShadow: '0 16px 48px rgba(23,58,54,0.18), 0 0 0 1px rgba(var(--accent2-rgb),0.07)',
          }}>
            {/* Name */}
            <div style={{
              textAlign: 'center',
              fontFamily: 'var(--font-cormorant, Georgia, serif)',
              fontSize: '1.4rem', fontWeight: 600,
              letterSpacing: '0.06em', color: 'var(--gold-bright)',
              marginBottom: '4px',
              textShadow: '0 0 20px rgba(var(--accent3-rgb),0.2)',
            }}>
              {display}
            </div>

            {/* Type */}
            <div style={{
              textAlign: 'center',
              fontFamily: 'var(--font-cormorant, Georgia, serif)',
              fontSize: '0.58rem', letterSpacing: '0.35em',
              textTransform: 'uppercase', color: 'var(--gold-dim)',
              marginBottom: '8px',
            }}>
              {chord.type}{bass ? ` · bass ${bass}` : ''}
            </div>

            {/* Divider */}
            <div style={{
              height: 1,
              background: 'linear-gradient(90deg, transparent, var(--gold-border-mid), transparent)',
              marginBottom: '8px',
            }} />

            {/* Diagram */}
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <ChordDiagram chord={chord} />
            </div>
          </div>

          {/* Arrow */}
          {arrowAbove ? (
            // Arrow at bottom of tooltip, pointing down toward trigger
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <div style={{ position: 'relative', width: 0, height: 0 }}>
                <div style={{
                  position: 'absolute', top: 0, left: '50%',
                  transform: 'translateX(-50%)',
                  width: 0, height: 0,
                  borderLeft: '8px solid transparent',
                  borderRight: '8px solid transparent',
                  borderTop: '8px solid var(--gold-border-mid)',
                }} />
                <div style={{
                  position: 'absolute', top: -1, left: '50%',
                  transform: 'translateX(-50%)',
                  width: 0, height: 0,
                  borderLeft: '7px solid transparent',
                  borderRight: '7px solid transparent',
                  borderTop: '7px solid var(--bg-surface)',
                }} />
              </div>
            </div>
          ) : (
            // Arrow at top of tooltip, pointing up toward trigger
            <div style={{ display: 'flex', justifyContent: 'center', order: -1 }}>
              <div style={{ position: 'relative', width: 0, height: 0 }}>
                <div style={{
                  position: 'absolute', bottom: 0, left: '50%',
                  transform: 'translateX(-50%)',
                  width: 0, height: 0,
                  borderLeft: '8px solid transparent',
                  borderRight: '8px solid transparent',
                  borderBottom: '8px solid var(--gold-border-mid)',
                }} />
                <div style={{
                  position: 'absolute', bottom: -1, left: '50%',
                  transform: 'translateX(-50%)',
                  width: 0, height: 0,
                  borderLeft: '7px solid transparent',
                  borderRight: '7px solid transparent',
                  borderBottom: '7px solid var(--bg-surface)',
                }} />
              </div>
            </div>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}

// ── Lyrics parser ────────────────────────────────────────────────────────────
export type LyricsSegment = { type: 'text' | 'chord'; content: string };

// Decode HTML entities at render time so old songs imported before the
// import-side entity decoder covered every case still display cleanly.
const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  nbsp: ' ', shy: '',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“',
  ndash: '–', mdash: '—', hellip: '…',
  laquo: '«', raquo: '»', sbquo: '‚', bdquo: '„',
  middot: '·', bull: '•',
  Ccedil: 'Ç', ccedil: 'ç',
  Atilde: 'Ã', atilde: 'ã',
  Eacute: 'É', eacute: 'é',
  Iacute: 'Í', iacute: 'í',
  Oacute: 'Ó', oacute: 'ó',
  Uacute: 'Ú', uacute: 'ú',
  Aacute: 'Á', aacute: 'á',
  egrave: 'è', agrave: 'à',
  igrave: 'ì', ograve: 'ò', ugrave: 'ù',
  ntilde: 'ñ', Ntilde: 'Ñ',
  szlig: 'ß',
  auml: 'ä', Auml: 'Ä',
  ouml: 'ö', Ouml: 'Ö',
  uuml: 'ü', Uuml: 'Ü',
};

function decodeEntitiesInline(s: string): string {
  if (!s.includes('&')) return s;
  return s
    .replace(/&#(\d+);/g, (_, n) => {
      const code = parseInt(n, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => {
      const code = parseInt(h, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&([a-zA-Z][a-zA-Z0-9]+);/g, (m, name) =>
      Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, name)
        ? NAMED_ENTITIES[name]
        : m,
    );
}

function pushText(segments: LyricsSegment[], content: string) {
  // Merge consecutive text runs so unresolved tokens fold back into lyrics.
  const last = segments[segments.length - 1];
  if (last && last.type === 'text') last.content += content;
  else segments.push({ type: 'text', content });
}

export function parseLyrics(rawText: string): LyricsSegment[] {
  const text = decodeEntitiesInline(rawText);
  const segments: LyricsSegment[] = [];
  let lastIndex = 0;
  CHORD_TOKEN.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = CHORD_TOKEN.exec(text)) !== null) {
    const token = match[1];
    if (match.index > lastIndex) {
      pushText(segments, text.slice(lastIndex, match.index));
    }
    // Only treat as a chord if it actually resolves to a shape; otherwise it's
    // ordinary text (e.g. a stray capital letter) and folds back in.
    if (resolveChord(token)) {
      segments.push({ type: 'chord', content: token });
    } else {
      pushText(segments, token);
    }
    lastIndex = CHORD_TOKEN.lastIndex;
  }

  if (lastIndex < text.length) {
    pushText(segments, text.slice(lastIndex));
  }

  return segments;
}
