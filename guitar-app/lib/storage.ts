import { Song, Playlist, Progression, Profile, Comment, Notification, RatingSummary } from '@/types';
import { supabase } from './supabase';

// ── Helpers ───────────────────────────────────────────────────────────────────
async function currentUserId(): Promise<string | null> {
  // getSession() reads the cached session locally; getUser() hits the network
  // to re-validate the token on every call, adding a round trip we don't need.
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.id ?? null;
}

type SongRow = {
  id: string; title: string; artist: string;
  chords: string[]; lyrics?: string | null; notes: string | null;
  language: string; bpm: number | null; rating: number | null;
  youtube_video_id: string | null;
  user_id: string | null;
  created_at?: string | null;
};

async function usernameMap(userIds: (string | null | undefined)[]): Promise<Map<string, string>> {
  const ids = Array.from(new Set(userIds.filter((x): x is string => !!x)));
  const out = new Map<string, string>();
  if (ids.length === 0) return out;
  const { data } = await supabase.from('profiles').select('id, username').in('id', ids);
  (data ?? []).forEach((p) => out.set(p.id, p.username));
  return out;
}

function mapSong(s: SongRow, names?: Map<string, string>): Song {
  return {
    id: s.id, title: s.title, artist: s.artist,
    chords: s.chords,
    lyrics: s.lyrics || undefined,
    notes: s.notes || undefined,
    language: s.language as 'greek' | 'english',
    bpm: s.bpm ?? undefined,
    rating: s.rating ?? undefined,
    youtubeVideoId: s.youtube_video_id || undefined,
    userId: s.user_id ?? undefined,
    uploaderUsername: (s.user_id && names?.get(s.user_id)) || undefined,
    createdAt: s.created_at ?? undefined,
  };
}

// ── Songs ─────────────────────────────────────────────────────────────────────
async function attachSongUsernames(rows: SongRow[]): Promise<Song[]> {
  const names = await usernameMap(rows.map((r) => r.user_id));
  return rows.map((r) => mapSong(r, names));
}

// ── Client-side cache (stale-while-revalidate) ──────────────────────────────
// Page navigations were re-fetching the full song list from Supabase every
// time, so returning to the library felt slow. We keep the last result in
// memory and serve it instantly, refreshing in the background. Mutations bust
// the cache so edits show up immediately.
let songsCache: Song[] | null = null;
const SONGS_TTL = 30_000; // ms before a background revalidation is triggered
let songsCacheAt = 0;
let songsInflight: Promise<Song[]> | null = null;
const songsListeners = new Set<(songs: Song[]) => void>();

// Full rows (with lyrics) already fetched this session, keyed by id.
const songDetailCache = new Map<string, Song>();

// The in-memory cache dies on a hard reload, so we also mirror the (lyrics-
// free, therefore small) list into localStorage: the first page after a
// reload paints instantly from it while a background refresh runs.
const SONGS_LS_KEY = 'songcord.songs.v1';
if (typeof window !== 'undefined') {
  try {
    const raw = window.localStorage.getItem(SONGS_LS_KEY);
    if (raw) { songsCache = JSON.parse(raw) as Song[]; songsCacheAt = 0; } // stale → revalidates on first use
  } catch { /* private mode / corrupted entry — start cold */ }
}

/** Subscribe to song-list updates (background revalidation, mutations). */
export const subscribeSongs = (cb: (songs: Song[]) => void): (() => void) => {
  songsListeners.add(cb);
  return () => { songsListeners.delete(cb); };
};

function setSongsCache(songs: Song[]) {
  songsCache = songs;
  songsCacheAt = Date.now();
  try { window.localStorage.setItem(SONGS_LS_KEY, JSON.stringify(songs)); } catch { /* quota/private mode */ }
  songsListeners.forEach((cb) => cb(songs));
}

// Everything the list views need — deliberately NOT lyrics, which are the
// bulk of the table's payload; the song page fetches its own full row.
const SONG_LIST_COLS = 'id, title, artist, chords, notes, language, bpm, rating, youtube_video_id, user_id, created_at';

async function fetchSongs(): Promise<Song[]> {
  // Profiles fetched in parallel (small table) instead of a serial second
  // round trip that had to wait for the song rows to come back.
  const [res, profRes] = await Promise.all([
    supabase.from('songs').select(SONG_LIST_COLS).order('created_at', { ascending: false }),
    supabase.from('profiles').select('id, username'),
  ]);
  if (res.error) { console.error('loadSongs:', res.error); return songsCache ?? []; }
  const names = new Map<string, string>();
  (profRes.data ?? []).forEach((p) => names.set(p.id, p.username));
  const songs = (res.data as unknown as SongRow[]).map((r) => mapSong(r, names));
  setSongsCache(songs);
  return songs;
}

export const loadSongs = async (): Promise<Song[]> => {
  // Fresh cache → serve instantly.
  if (songsCache) {
    // Stale → kick a background revalidation (listeners get the fresh data).
    if (Date.now() - songsCacheAt > SONGS_TTL && !songsInflight) {
      songsInflight = fetchSongs().finally(() => { songsInflight = null; });
    }
    return songsCache;
  }
  // No cache → coalesce concurrent callers onto one request.
  if (!songsInflight) {
    songsInflight = fetchSongs().finally(() => { songsInflight = null; });
  }
  return songsInflight;
};

/** Force a network refresh and update the cache + listeners. */
export const refreshSongs = async (): Promise<Song[]> => {
  songsInflight = fetchSongs().finally(() => { songsInflight = null; });
  return songsInflight;
};

/** Drop the cache (call on sign-in/out — RLS scopes results per user). */
export const clearSongsCache = (): void => {
  songsCache = null;
  songsCacheAt = 0;
  songDetailCache.clear();
  try { window.localStorage.removeItem(SONGS_LS_KEY); } catch { /* unavailable */ }
};

export const loadAllPublicSongs = async (): Promise<Song[]> => {
  const { data, error } = await supabase.from('songs').select('*').eq('is_public', true).order('created_at', { ascending: false });
  if (error) { console.error('loadAllPublicSongs:', error); return []; }
  return attachSongUsernames(data as SongRow[]);
};

export const loadSongsByUser = async (userId: string): Promise<Song[]> => {
  const { data, error } = await supabase.from('songs').select(SONG_LIST_COLS).eq('user_id', userId).order('created_at', { ascending: false });
  if (error) { console.error('loadSongsByUser:', error); return []; }
  return attachSongUsernames(data as unknown as SongRow[]);
};

export const loadSongById = async (id: string): Promise<Song | null> => {
  // The list cache holds lyrics-free rows, so the song page always needs the
  // full row — but only once per session (re-opens are instant).
  const cached = songDetailCache.get(id);
  if (cached) return cached;
  const { data, error } = await supabase.from('songs').select('*').eq('id', id).maybeSingle();
  if (error || !data) return null;
  // Reuse the uploader name from the list cache when we have it — skips a round trip.
  const listName = songsCache?.find((s) => s.id === id)?.uploaderUsername;
  let song: Song;
  if (data.user_id && !listName) {
    [song] = await attachSongUsernames([data as SongRow]);
  } else {
    song = mapSong(data as SongRow);
    song.uploaderUsername = listName;
  }
  songDetailCache.set(id, song);
  return song;
};

export const addSong = async (song: Omit<Song, 'id'>): Promise<Song[]> => {
  const uid = await currentUserId();
  if (!uid) throw new Error('Not signed in');
  const { error } = await supabase.from('songs').insert({
    title: song.title, artist: song.artist, chords: song.chords,
    lyrics: song.lyrics || null, notes: song.notes || null,
    language: song.language, youtube_video_id: song.youtubeVideoId || null,
    user_id: uid,
  });
  if (error) { console.error('addSong:', error); throw new Error('Failed to add song'); }
  return refreshSongs();
};

export const deleteSong = async (id: string): Promise<Song[]> => {
  const { error } = await supabase.from('songs').delete().eq('id', id);
  if (error) { console.error('deleteSong:', error); throw new Error('Failed to delete song'); }
  songDetailCache.delete(id);
  return refreshSongs();
};

export const updateSong = async (id: string, s: Partial<Song>): Promise<Song[]> => {
  const { error } = await supabase.from('songs').update({
    title: s.title, artist: s.artist, chords: s.chords,
    lyrics: s.lyrics || null, notes: s.notes || null,
    language: s.language,
    bpm: s.bpm ?? null, rating: s.rating ?? null,
    youtube_video_id: s.youtubeVideoId ?? null,
    updated_at: new Date().toISOString(),
  }).eq('id', id);
  if (error) { console.error('updateSong:', error); throw new Error('Failed to update song'); }
  songDetailCache.delete(id);
  return refreshSongs();
};

// ── Song views (cross-device play counts, powers "Most watched") ──────────────
/** Load this user's per-song open counts as a { songId: count } map. */
export const loadPlayCounts = async (): Promise<Record<string, number>> => {
  const uid = await currentUserId();
  if (!uid) return {};
  const { data, error } = await supabase.from('song_views').select('song_id, count').eq('user_id', uid);
  if (error) { console.error('loadPlayCounts:', error); return {}; }
  const out: Record<string, number> = {};
  (data ?? []).forEach((r) => { out[r.song_id] = r.count; });
  return out;
};

/** Log a song open (anonymous visitors count towards popularity; members also
 *  get their per-user counter bumped). Atomic, server-side. */
export const bumpSongView = async (songId: string): Promise<void> => {
  const { error } = await supabase.rpc('bump_song_view', { p_song_id: songId });
  if (error) console.error('bumpSongView:', error);
};

// ── Popularity (time-windowed, community-wide) ───────────────────────────────
export type PopularWindow = 7 | 30 | 0; // days; 0 = all time

/** Song ids ranked by opens in the last N days (0 = all time). Anonymous OK. */
export const loadPopularSongs = async (days: PopularWindow, limit = 50): Promise<{ songId: string; views: number }[]> => {
  const { data, error } = await supabase.rpc('popular_songs', { p_days: days, p_limit: limit });
  if (error) { console.error('loadPopularSongs:', error); return []; }
  return (data ?? []).map((r: { song_id: string; views: number }) => ({ songId: r.song_id, views: Number(r.views) }));
};

/** Songs the signed-in member opened most recently (newest first). */
export const loadRecentlyViewed = async (limit = 8): Promise<Song[]> => {
  const uid = await currentUserId();
  if (!uid) return [];
  const { data, error } = await supabase.rpc('recently_viewed', { p_limit: limit });
  if (error) { console.error('loadRecentlyViewed:', error); return []; }
  const ids: string[] = (data ?? []).map((r: { song_id: string }) => r.song_id);
  if (ids.length === 0) return [];
  const all = await loadSongs();
  const byId = new Map(all.map((s) => [s.id, s]));
  return ids.map((id) => byId.get(id)).filter((s): s is Song => !!s);
};

// ── Community ratings ────────────────────────────────────────────────────────
/** { songId: { avg, count } } for every rated song. */
export const loadRatingSummary = async (): Promise<Record<string, RatingSummary>> => {
  const { data, error } = await supabase.from('song_rating_summary').select('song_id, avg_stars, rating_count');
  if (error) { console.error('loadRatingSummary:', error); return {}; }
  const out: Record<string, RatingSummary> = {};
  (data ?? []).forEach((r) => { out[r.song_id] = { avg: Number(r.avg_stars), count: r.rating_count }; });
  return out;
};

/** The signed-in member's own ratings as { songId: stars }. */
export const loadMyRatings = async (): Promise<Record<string, number>> => {
  const uid = await currentUserId();
  if (!uid) return {};
  const { data, error } = await supabase.from('song_ratings').select('song_id, stars').eq('user_id', uid);
  if (error) { console.error('loadMyRatings:', error); return {}; }
  const out: Record<string, number> = {};
  (data ?? []).forEach((r) => { out[r.song_id] = r.stars; });
  return out;
};

/** Set (1–5) or clear (null) the caller's rating for a song. Requires sign-in. */
export const rateSong = async (songId: string, stars: number | null): Promise<void> => {
  const { error } = await supabase.rpc('rate_song', { p_song_id: songId, p_stars: stars });
  if (error) { console.error('rateSong:', error); throw new Error('Failed to save rating'); }
};

export const exportSongs = async (): Promise<void> => {
  // Full rows here — the list cache intentionally has no lyrics.
  const { data } = await supabase.from('songs').select('*').order('created_at', { ascending: false });
  const songs = await attachSongUsernames((data ?? []) as SongRow[]);
  const dataStr = JSON.stringify(songs, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = `guitar-songs-${new Date().toISOString().split('T')[0]}.json`;
  link.click();
  URL.revokeObjectURL(url);
};

export const importSongs = async (file: File): Promise<Song[]> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const songs = JSON.parse(e.target?.result as string) as Song[];
        const uid = await currentUserId();
        if (!uid) return reject(new Error('Not signed in'));
        const rows = songs.map((s) => ({
          title: s.title, artist: s.artist, chords: s.chords,
          lyrics: s.lyrics || null, notes: s.notes || null,
          language: s.language, user_id: uid,
        }));
        const { error } = await supabase.from('songs').insert(rows);
        if (error) reject(new Error('Failed to import songs'));
        else resolve(await refreshSongs());
      } catch { reject(new Error('Invalid file format')); }
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsText(file);
  });
};

// ── Playlists ─────────────────────────────────────────────────────────────────
type PlaylistRow = {
  id: string; name: string; song_ids: string[] | null;
  user_id: string | null; is_public: boolean | null;
  cloned_from_user_id?: string | null;
  cloned_from_playlist_id?: string | null;
};

function mapPlaylist(p: PlaylistRow, names?: Map<string, string>): Playlist {
  return {
    id: p.id, name: p.name, song_ids: p.song_ids ?? [],
    userId: p.user_id ?? undefined,
    ownerUsername: (p.user_id && names?.get(p.user_id)) || undefined,
    isPublic: p.is_public ?? undefined,
    clonedFromUserId: p.cloned_from_user_id ?? undefined,
    clonedFromUsername: (p.cloned_from_user_id && names?.get(p.cloned_from_user_id)) || undefined,
    clonedFromPlaylistId: p.cloned_from_playlist_id ?? undefined,
  };
}

async function attachPlaylistUsernames(rows: PlaylistRow[]): Promise<Playlist[]> {
  const ids = rows.flatMap((r) => [r.user_id, r.cloned_from_user_id ?? null]);
  const names = await usernameMap(ids);
  return rows.map((r) => mapPlaylist(r, names));
}

export const loadPlaylists = async (): Promise<Playlist[]> => {
  const uid = await currentUserId();
  let q = supabase.from('playlists').select('*').order('created_at', { ascending: false });
  if (uid) q = q.eq('user_id', uid);
  const { data, error } = await q;
  if (error) { console.error('loadPlaylists:', error); return []; }
  return attachPlaylistUsernames(data as PlaylistRow[]);
};

/** Ordered song ids of one playlist (for the song page's previous/next strip). */
export const loadPlaylistSongIds = async (id: string): Promise<string[]> => {
  const { data, error } = await supabase.from('playlists').select('song_ids').eq('id', id).maybeSingle();
  if (error || !data) return [];
  return (data.song_ids as string[] | null) ?? [];
};

export const loadPlaylistsByUser = async (userId: string): Promise<Playlist[]> => {
  const { data, error } = await supabase.from('playlists').select('*').eq('user_id', userId).order('created_at', { ascending: false });
  if (error) { console.error('loadPlaylistsByUser:', error); return []; }
  return attachPlaylistUsernames(data as PlaylistRow[]);
};

export const addPlaylist = async (name: string): Promise<Playlist[]> => {
  const uid = await currentUserId();
  if (!uid) throw new Error('Not signed in');
  const { error } = await supabase.from('playlists').insert({ name, song_ids: [], user_id: uid });
  if (error) { console.error('addPlaylist:', error); throw new Error(error.message); }
  return loadPlaylists();
};

export const renamePlaylist = async (id: string, name: string): Promise<void> => {
  const { error } = await supabase.from('playlists').update({ name }).eq('id', id);
  if (error) throw new Error('Failed to rename playlist');
};

export const updatePlaylistSongs = async (id: string, song_ids: string[]): Promise<void> => {
  const { error } = await supabase.from('playlists').update({ song_ids }).eq('id', id);
  if (error) throw new Error('Failed to update playlist');
};

export const deletePlaylist = async (id: string): Promise<Playlist[]> => {
  const { error } = await supabase.from('playlists').delete().eq('id', id);
  if (error) throw new Error('Failed to delete playlist');
  return loadPlaylists();
};

// Clone another user's playlist into the signed-in user's library.
// Preserves original creator attribution via cloned_from_* columns.
export const clonePlaylist = async (source: Playlist): Promise<Playlist[]> => {
  const uid = await currentUserId();
  if (!uid) throw new Error('Not signed in');
  if (source.userId === uid) throw new Error('That playlist is already yours');

  // Prevent duplicate clone: reject if the user already has a clone of this playlist id
  const { data: existing } = await supabase
    .from('playlists')
    .select('id')
    .eq('user_id', uid)
    .eq('cloned_from_playlist_id', source.id)
    .maybeSingle();
  if (existing) throw new Error('You already added this playlist');

  const insertRow = {
    name: source.name,
    song_ids: source.song_ids,
    user_id: uid,
    cloned_from_user_id: source.userId ?? null,
    cloned_from_playlist_id: source.id,
  };
  const { error } = await supabase.from('playlists').insert(insertRow);
  if (error) throw new Error(error.message);
  return loadPlaylists();
};

// Check if viewer has already cloned a given source playlist.
export const hasClonedPlaylist = async (sourceId: string): Promise<boolean> => {
  const uid = await currentUserId();
  if (!uid) return false;
  const { data } = await supabase
    .from('playlists')
    .select('id')
    .eq('user_id', uid)
    .eq('cloned_from_playlist_id', sourceId)
    .maybeSingle();
  return !!data;
};

// ── Progressions (private per user) ───────────────────────────────────────────
export const loadProgressions = async (): Promise<Progression[]> => {
  const uid = await currentUserId();
  if (!uid) return [];
  const { data, error } = await supabase
    .from('progressions')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false });
  if (error) { console.error('loadProgressions:', error); return []; }
  return data.map((p) => ({ id: p.id, name: p.name, chords: p.chords ?? [], bpm: p.bpm ?? 100 }));
};

export const addProgression = async (name: string, chords: string[], bpm: number): Promise<Progression[]> => {
  const uid = await currentUserId();
  if (!uid) throw new Error('Not signed in');
  const { error } = await supabase.from('progressions').insert({ name, chords, bpm, user_id: uid });
  if (error) throw new Error(error.message);
  return loadProgressions();
};

export const updateProgression = async (id: string, updates: Partial<Pick<Progression, 'name' | 'chords' | 'bpm'>>): Promise<void> => {
  const uid = await currentUserId();
  if (!uid) throw new Error('Not signed in');
  const { error } = await supabase
    .from('progressions')
    .update(updates)
    .eq('id', id)
    .eq('user_id', uid);
  if (error) throw new Error(error.message);
};

export const deleteProgression = async (id: string): Promise<Progression[]> => {
  const uid = await currentUserId();
  if (!uid) throw new Error('Not signed in');
  const { error } = await supabase
    .from('progressions')
    .delete()
    .eq('id', id)
    .eq('user_id', uid);
  if (error) throw new Error(error.message);
  return loadProgressions();
};

// ── Profiles ──────────────────────────────────────────────────────────────────
export const loadProfile = async (username: string): Promise<Profile | null> => {
  const { data, error } = await supabase.from('profiles').select('*').ilike('username', username).maybeSingle();
  if (error || !data) return null;
  return { id: data.id, username: data.username, displayName: data.display_name ?? undefined, bio: data.bio ?? undefined };
};

export const loadProfileById = async (id: string): Promise<Profile | null> => {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', id).maybeSingle();
  if (error || !data) return null;
  return { id: data.id, username: data.username, displayName: data.display_name ?? undefined, bio: data.bio ?? undefined };
};

export const searchProfiles = async (q: string): Promise<Profile[]> => {
  const term = q.trim();
  if (!term) return [];
  const { data, error } = await supabase.from('profiles').select('*').ilike('username', `%${term}%`).limit(30);
  if (error) return [];
  return data.map((p) => ({ id: p.id, username: p.username, displayName: p.display_name ?? undefined, bio: p.bio ?? undefined }));
};

// ── Favorites ─────────────────────────────────────────────────────────────────
export const loadFavoriteIds = async (): Promise<Set<string>> => {
  const uid = await currentUserId();
  if (!uid) return new Set();
  const { data, error } = await supabase.from('favorites').select('song_id').eq('user_id', uid);
  if (error) return new Set();
  return new Set(data.map((r) => r.song_id));
};

export const loadFavoriteSongs = async (): Promise<Song[]> => {
  const uid = await currentUserId();
  if (!uid) return [];
  const { data, error } = await supabase
    .from('favorites')
    .select('song_id, created_at')
    .eq('user_id', uid)
    .order('created_at', { ascending: false });
  if (error) { console.error('loadFavoriteSongs:', error); return []; }
  const ids = (data ?? []).map((r) => r.song_id);
  if (ids.length === 0) return [];
  const { data: songs } = await supabase.from('songs').select(SONG_LIST_COLS).in('id', ids);
  const order = new Map(ids.map((id, i) => [id, i]));
  const sorted = (songs as unknown as SongRow[] | null ?? []).sort(
    (a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)
  );
  return attachSongUsernames(sorted);
};

export const toggleFavorite = async (songId: string): Promise<boolean> => {
  const uid = await currentUserId();
  if (!uid) throw new Error('Not signed in');
  const { data: existing } = await supabase.from('favorites').select('song_id').eq('user_id', uid).eq('song_id', songId).maybeSingle();
  if (existing) {
    await supabase.from('favorites').delete().eq('user_id', uid).eq('song_id', songId);
    return false;
  }
  await supabase.from('favorites').insert({ user_id: uid, song_id: songId });
  return true;
};

// ── Follows ───────────────────────────────────────────────────────────────────
export const loadFollowingIds = async (): Promise<Set<string>> => {
  const uid = await currentUserId();
  if (!uid) return new Set();
  const { data, error } = await supabase.from('follows').select('following_id').eq('follower_id', uid);
  if (error) return new Set();
  return new Set(data.map((r) => r.following_id));
};

export const isFollowing = async (userId: string): Promise<boolean> => {
  const uid = await currentUserId();
  if (!uid || uid === userId) return false;
  const { data } = await supabase.from('follows').select('following_id').eq('follower_id', uid).eq('following_id', userId).maybeSingle();
  return !!data;
};

export const toggleFollow = async (userId: string): Promise<boolean> => {
  const uid = await currentUserId();
  if (!uid) throw new Error('Not signed in');
  if (uid === userId) return false;
  const { data: existing } = await supabase.from('follows').select('following_id').eq('follower_id', uid).eq('following_id', userId).maybeSingle();
  if (existing) {
    await supabase.from('follows').delete().eq('follower_id', uid).eq('following_id', userId);
    return false;
  }
  await supabase.from('follows').insert({ follower_id: uid, following_id: userId });
  return true;
};

export const loadFollowers = async (userId: string): Promise<Profile[]> => {
  const { data } = await supabase.from('follows').select('follower_id').eq('following_id', userId);
  const ids = (data ?? []).map((r) => r.follower_id);
  if (ids.length === 0) return [];
  const { data: profs } = await supabase.from('profiles').select('*').in('id', ids);
  return (profs ?? []).map((p) => ({ id: p.id, username: p.username, displayName: p.display_name ?? undefined, bio: p.bio ?? undefined }));
};

export const loadFollowing = async (userId: string): Promise<Profile[]> => {
  const { data } = await supabase.from('follows').select('following_id').eq('follower_id', userId);
  const ids = (data ?? []).map((r) => r.following_id);
  if (ids.length === 0) return [];
  const { data: profs } = await supabase.from('profiles').select('*').in('id', ids);
  return (profs ?? []).map((p) => ({ id: p.id, username: p.username, displayName: p.display_name ?? undefined, bio: p.bio ?? undefined }));
};

export const loadFollowCounts = async (userId: string): Promise<{ followers: number; following: number }> => {
  const [fRes, gRes] = await Promise.all([
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('following_id', userId),
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', userId),
  ]);
  return { followers: fRes.count ?? 0, following: gRes.count ?? 0 };
};

export const loadFeed = async (): Promise<Song[]> => {
  const uid = await currentUserId();
  if (!uid) return [];
  const { data: follows } = await supabase
    .from('follows')
    .select('following_id, created_at')
    .eq('follower_id', uid);
  const rows = follows ?? [];
  if (rows.length === 0) return [];

  // One query per followed user — only songs uploaded after the follow started
  const perUser = await Promise.all(
    rows.map(async (f) => {
      const { data } = await supabase
        .from('songs')
        .select(SONG_LIST_COLS)
        .eq('user_id', f.following_id)
        .gt('created_at', f.created_at)
        .order('created_at', { ascending: false })
        .limit(60);
      return (data ?? []) as unknown as SongRow[];
    })
  );
  const merged = perUser.flat()
    .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
    .slice(0, 60);
  return attachSongUsernames(merged);
};

// ── Comments ──────────────────────────────────────────────────────────────────
type CommentRow = {
  id: string; song_id: string; user_id: string; body: string; created_at: string;
};

export const loadComments = async (songId: string): Promise<Comment[]> => {
  const { data, error } = await supabase
    .from('comments')
    .select('*')
    .eq('song_id', songId)
    .order('created_at', { ascending: true });
  if (error) return [];
  const rows = data as CommentRow[];
  const names = await usernameMap(rows.map((c) => c.user_id));
  return rows.map((c) => ({
    id: c.id, songId: c.song_id, userId: c.user_id,
    username: names.get(c.user_id) ?? 'unknown',
    body: c.body, createdAt: c.created_at,
  }));
};

export const addComment = async (songId: string, body: string): Promise<void> => {
  const uid = await currentUserId();
  if (!uid) throw new Error('Not signed in');
  const trimmed = body.trim();
  if (!trimmed) return;
  const { error } = await supabase.from('comments').insert({ song_id: songId, user_id: uid, body: trimmed });
  if (error) throw new Error(error.message);
};

export const deleteComment = async (id: string): Promise<void> => {
  const { error } = await supabase.from('comments').delete().eq('id', id);
  if (error) throw new Error(error.message);
};

// ── Notifications ─────────────────────────────────────────────────────────────
type NotificationRow = {
  id: string; type: string; actor_id: string | null;
  song_id: string | null; created_at: string; read_at: string | null;
};

export const loadNotifications = async (limit = 30): Promise<Notification[]> => {
  const uid = await currentUserId();
  if (!uid) return [];
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) return [];
  const rows = data as NotificationRow[];
  const names = await usernameMap(rows.map((r) => r.actor_id));

  // Fetch song titles for notifications that reference songs
  const songIds = Array.from(new Set(rows.map((r) => r.song_id).filter((x): x is string => !!x)));
  const titles = new Map<string, string>();
  if (songIds.length > 0) {
    const { data: ss } = await supabase.from('songs').select('id, title').in('id', songIds);
    (ss ?? []).forEach((s) => titles.set(s.id, s.title));
  }

  return rows.map((r) => ({
    id: r.id, type: r.type,
    actorId: r.actor_id ?? undefined,
    actorUsername: (r.actor_id && names.get(r.actor_id)) || undefined,
    songId: r.song_id ?? undefined,
    songTitle: (r.song_id && titles.get(r.song_id)) || undefined,
    createdAt: r.created_at,
    readAt: r.read_at ?? undefined,
  }));
};

export const countUnreadNotifications = async (): Promise<number> => {
  const uid = await currentUserId();
  if (!uid) return 0;
  const { count } = await supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', uid)
    .is('read_at', null);
  return count ?? 0;
};

export const markAllNotificationsRead = async (): Promise<void> => {
  const uid = await currentUserId();
  if (!uid) return;
  await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', uid).is('read_at', null);
};
