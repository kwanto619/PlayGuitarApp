'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { Song } from '@/types';
import { loadSongs, loadPlayCounts, loadPlaylistSongIds } from '@/lib/storage';
import { useRatings } from '@/lib/useRatings';
import { filterAndSortSongs, SORT_KEYS, SONGS_PAGE_SIZE, type SortKey } from '@/lib/songOrder';

// Previous / next song strip on the song page. Follows the list the user came
// from (the URL already carries it): a playlist, an artist's page, or the
// Songs library with its language / search / sort. Anything else (favorites,
// top, feed…) falls back to the Songs library's default order.

type Context =
  | { kind: 'playlist'; playlistId: string }
  | { kind: 'artist'; artist: string }
  | { kind: 'library'; lang: 'all' | 'greek' | 'english'; q: string; sort: SortKey };

function readContext(sp: URLSearchParams): Context {
  const playlistId = sp.get('playlistId');
  if (sp.get('from') === 'playlist' && playlistId) return { kind: 'playlist', playlistId };
  const artist = sp.get('fromArtist');
  if (artist) return { kind: 'artist', artist };
  const lang = sp.get('fromLang');
  const sort = sp.get('fromSort') as SortKey | null;
  return {
    kind: 'library',
    lang: lang === 'greek' || lang === 'english' ? lang : 'all',
    q: sp.get('fromQ') ?? '',
    sort: sort && SORT_KEYS.includes(sort) ? sort : 'newest',
  };
}

export default function SongNeighbors({ songId }: { songId: string }) {
  const searchParams = useSearchParams();
  const qs = searchParams.toString();
  const { summaryOf, loaded: ratingsLoaded } = useRatings();
  const [list, setList] = useState<Song[] | null>(null);
  const [allSongs, setAllSongs] = useState<Song[] | null>(null);
  const [playlistIds, setPlaylistIds] = useState<string[] | null>(null);
  const [playCounts, setPlayCounts] = useState<Record<string, number> | null>(null);

  const ctx = readContext(new URLSearchParams(qs));
  const ctxKey = JSON.stringify(ctx);

  // Fetch what the chosen context needs (songs list is cached app-wide).
  useEffect(() => {
    let alive = true;
    const c = JSON.parse(ctxKey) as Context;
    loadSongs().then((s) => { if (alive) setAllSongs(s); });
    if (c.kind === 'playlist') loadPlaylistSongIds(c.playlistId).then((ids) => { if (alive) setPlaylistIds(ids); });
    if (c.kind === 'library' && c.sort === 'watched') loadPlayCounts().then((p) => { if (alive) setPlayCounts(p); });
    return () => { alive = false; };
  }, [ctxKey]);

  useEffect(() => {
    if (!allSongs) return;
    const c = JSON.parse(ctxKey) as Context;
    if (c.kind === 'playlist') {
      if (!playlistIds) return;
      const byId = new Map(allSongs.map((s) => [s.id, s]));
      setList(playlistIds.map((id) => byId.get(id)).filter(Boolean) as Song[]);
    } else if (c.kind === 'artist') {
      const a = c.artist.trim().toLowerCase();
      setList(allSongs.filter((s) => s.artist.trim().toLowerCase() === a));
    } else {
      if (c.sort === 'watched' && !playCounts) return;
      if (c.sort === 'rating' && !ratingsLoaded) return;
      setList(filterAndSortSongs(allSongs, c, summaryOf, playCounts ?? {}));
    }
    // summaryOf is a fresh closure each render; ratingsLoaded tracks readiness.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allSongs, playlistIds, playCounts, ratingsLoaded, ctxKey]);

  const idx = list ? list.findIndex((s) => s.id === songId) : -1;
  const prev = idx > 0 ? list![idx - 1] : null;
  const next = idx >= 0 && list && idx < list.length - 1 ? list[idx + 1] : null;

  const hrefFor = (target: Song, targetIdx: number) => {
    const p = new URLSearchParams(qs);
    // Keep "← Songs" returning to the page the target song is on.
    if (ctx.kind === 'library') p.set('fromPage', String(Math.floor(targetIdx / SONGS_PAGE_SIZE) + 1));
    const s = p.toString();
    return s ? `/songs/${target.id}?${s}` : `/songs/${target.id}`;
  };

  // Reserve the row's height while loading so the page doesn't jump.
  if (!list) return <div className="song-nav" aria-hidden="true" />;
  if (idx < 0 || (!prev && !next)) return null;

  return (
    <nav className="song-nav" aria-label="Previous and next song">
      {prev ? (
        <Link href={hrefFor(prev, idx - 1)} className="song-nav-btn song-nav-prev" title={`${prev.title} — ${prev.artist}`}>
          <span className="song-nav-arrow" aria-hidden="true">‹</span>
          <span className="song-nav-text">
            <span className="song-nav-label">Previous</span>
            <span className="song-nav-title">{prev.title}</span>
            <span className="song-nav-artist">{prev.artist}</span>
          </span>
        </Link>
      ) : <span className="song-nav-spacer" />}

      <span className="song-nav-count">{idx + 1} / {list.length}</span>

      {next ? (
        <Link href={hrefFor(next, idx + 1)} className="song-nav-btn song-nav-next" title={`${next.title} — ${next.artist}`}>
          <span className="song-nav-text">
            <span className="song-nav-label">Next</span>
            <span className="song-nav-title">{next.title}</span>
            <span className="song-nav-artist">{next.artist}</span>
          </span>
          <span className="song-nav-arrow" aria-hidden="true">›</span>
        </Link>
      ) : <span className="song-nav-spacer" />}
    </nav>
  );
}
