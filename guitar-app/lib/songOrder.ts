import type { Song, RatingSummary } from '@/types';

// Shared by the Songs library and the song page's previous/next strip, so
// "next song" always follows exactly the order the list showed.

export type SortKey = 'newest' | 'oldest' | 'rating' | 'watched';
export const SORT_KEYS: SortKey[] = ['newest', 'oldest', 'rating', 'watched'];

export const SONGS_PAGE_SIZE = 20;

export interface SongListFilter {
  lang: 'all' | 'greek' | 'english';
  q: string;
  sort: SortKey;
}

export function filterAndSortSongs(
  songs: Song[],
  { lang, q, sort }: SongListFilter,
  summaryOf: (id: string) => RatingSummary | undefined,
  playCounts: Record<string, number>,
): Song[] {
  const query = q.trim().toLowerCase();
  const filtered = songs.filter((s) => {
    if (lang !== 'all' && s.language !== lang) return false;
    if (query) return s.title.toLowerCase().includes(query) || s.artist.toLowerCase().includes(query);
    return true;
  });

  const byNewest = (a: Song, b: Song) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
  return [...filtered].sort((a, b) => {
    switch (sort) {
      case 'oldest':  return (a.createdAt ?? '').localeCompare(b.createdAt ?? '');
      // Ties fall back to newest so ordering is stable & meaningful.
      case 'rating': {
        // Community average first, then vote count, then recency.
        const ra = summaryOf(a.id), rb = summaryOf(b.id);
        return (rb?.avg ?? 0) - (ra?.avg ?? 0) || (rb?.count ?? 0) - (ra?.count ?? 0) || byNewest(a, b);
      }
      case 'watched': return (playCounts[b.id] ?? 0) - (playCounts[a.id] ?? 0) || byNewest(a, b);
      default:        return byNewest(a, b);
    }
  });
}
