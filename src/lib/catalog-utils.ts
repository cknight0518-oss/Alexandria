import type { CatalogBook } from "@/types/catalog";
import type { LibraryState, UserTastes } from "@/types/state";

export interface FacetItem {
  label: string;
  count: number;
}

export interface CatalogFacets {
  broad: FacetItem[];
  genres: FacetItem[];
  moods: FacetItem[];
}

const BROAD_SUBJECTS = new Set(["Fiction", "Nonfiction"]);

export function getCoverProxyUrl(coverUrl: string): string {
  return `/api/v1/cover?url=${encodeURIComponent(coverUrl)}`;
}

export function formatReadingTime(minutes: number): string {
  const safe = Math.max(1, Math.round(minutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

/**
 * Dynamically derives Broad, Genres, and Moods directly from the actual
 * catalog collection—never hardcoded to a static demo list.
 */
export function deriveCatalogFacets(books: CatalogBook[]): CatalogFacets {
  const broadMap = new Map<string, number>();
  const genreMap = new Map<string, number>();
  const moodMap = new Map<string, number>();

  for (const book of books) {
    for (const subject of book.subjects) {
      if (BROAD_SUBJECTS.has(subject)) {
        broadMap.set(subject, (broadMap.get(subject) ?? 0) + 1);
      } else {
        genreMap.set(subject, (genreMap.get(subject) ?? 0) + 1);
      }
    }
    for (const mood of book.moods) {
      moodMap.set(mood, (moodMap.get(mood) ?? 0) + 1);
    }
  }

  const sortByCountDesc = (map: Map<string, number>): FacetItem[] =>
    Array.from(map.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  return {
    broad: sortByCountDesc(broadMap),
    genres: sortByCountDesc(genreMap),
    moods: sortByCountDesc(moodMap),
  };
}

export function scoreBookForTastes(
  book: CatalogBook,
  tastes: UserTastes
): number {
  let score = 0;
  const subjectSet = new Set(book.subjects.map((s) => s.toLowerCase()));
  const moodSet = new Set(book.moods.map((m) => m.toLowerCase()));

  for (const b of tastes.broad) {
    if (subjectSet.has(b.toLowerCase())) score += 1;
  }
  for (const g of tastes.genres) {
    if (subjectSet.has(g.toLowerCase())) score += 3;
  }
  for (const m of tastes.moods) {
    if (moodSet.has(m.toLowerCase())) score += 2;
  }

  return score;
}

/**
 * Picks a "Surprise Me" book: unread, matching saved tastes, on the shorter end
 * of reading length (<= 5 hours / 300 minutes), with graceful fallbacks.
 */
export function pickSurpriseBook(
  books: CatalogBook[],
  state: LibraryState | null
): CatalogBook | null {
  if (books.length === 0) return null;

  const sentSlugs = new Set(Object.keys(state?.sent ?? {}));
  const tastes: UserTastes = state?.tastes ?? {
    broad: [],
    genres: [],
    moods: [],
  };
  const hasTastes =
    tastes.broad.length > 0 ||
    tastes.genres.length > 0 ||
    tastes.moods.length > 0;

  const unread = books.filter((b) => !sentSlugs.has(b.slug));
  const basePool = unread.length > 0 ? unread : books;

  const shortPool = basePool.filter((b) => b.readingTimeMinutes <= 300);
  const lengthPool = shortPool.length > 0 ? shortPool : basePool;

  if (hasTastes) {
    const tasteMatched = lengthPool.filter(
      (b) => scoreBookForTastes(b, tastes) > 0
    );
    if (tasteMatched.length > 0) {
      // Favor stronger taste matches while keeping discovery genuinely surprising
      const maxScore = Math.max(
        ...tasteMatched.map((b) => scoreBookForTastes(b, tastes))
      );
      const topTier = tasteMatched.filter(
        (b) => scoreBookForTastes(b, tastes) >= Math.max(1, maxScore - 2)
      );
      const finalPool = topTier.length >= 3 ? topTier : tasteMatched;
      return finalPool[Math.floor(Math.random() * finalPool.length)];
    }
  }

  return lengthPool[Math.floor(Math.random() * lengthPool.length)];
}
