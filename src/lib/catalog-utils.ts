import type { CatalogBook } from "@/types/catalog";
import type { LibraryState, UserTastes } from "@/types/state";

export type SortMode =
  | "length_asc"
  | "length_desc"
  | "title_asc"
  | "title_desc"
  | "author_asc"
  | "author_desc"
  | "random";

export type FilterMatchMode = "any" | "all";

export interface CatalogFilterCriteria {
  query: string;
  genres: string[];
  moods: string[];
  matchMode: FilterMatchMode;
}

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

const AUTHOR_SUFFIXES = new Set(["jr.", "jr", "sr.", "sr", "ii", "iii", "iv", "v"]);
const SURNAME_PARTICLES = new Set([
  "de",
  "du",
  "da",
  "di",
  "del",
  "della",
  "la",
  "le",
  "van",
  "von",
  "st",
  "st.",
]);

/**
 * Extracts a normalized "lastname, firstname" sort key from an author string.
 * Handles comma-separated co-authors (uses primary author), generational suffixes,
 * and common surname particles (e.g. "W. E. B. Du Bois" -> "du bois, w. e. b.").
 */
export function getAuthorSortKey(author: string): string {
  const primary = author.split(",")[0]?.trim() ?? "";
  if (!primary) return "";

  const tokens = primary.split(/\s+/).filter(Boolean);
  while (
    tokens.length > 1 &&
    AUTHOR_SUFFIXES.has(tokens[tokens.length - 1].toLowerCase())
  ) {
    tokens.pop();
  }

  if (tokens.length <= 1) {
    return (tokens[0] ?? "").toLowerCase();
  }

  let surnameStart = tokens.length - 1;
  while (
    surnameStart > 1 &&
    SURNAME_PARTICLES.has(tokens[surnameStart - 1].toLowerCase())
  ) {
    surnameStart -= 1;
  }

  const surname = tokens.slice(surnameStart).join(" ").toLowerCase();
  const given = tokens.slice(0, surnameStart).join(" ").toLowerCase();
  return `${surname}, ${given}`;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic Fisher-Yates shuffle keyed by seed so the random order stays
 * stable across UI state updates (like toggling TBR) until re-shuffled.
 */
export function shuffleCatalogBooks(
  books: CatalogBook[],
  seed: number
): CatalogBook[] {
  const copy = [...books];
  const rand = mulberry32(seed || 1);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function sortCatalogBooks(
  books: CatalogBook[],
  sortMode: SortMode,
  shuffleSeed: number
): CatalogBook[] {
  if (sortMode === "random") {
    return shuffleCatalogBooks(books, shuffleSeed);
  }

  const sorted = [...books];

  if (sortMode === "length_asc") {
    sorted.sort(
      (a, b) =>
        a.readingTimeMinutes - b.readingTimeMinutes ||
        a.title.localeCompare(b.title)
    );
  } else if (sortMode === "length_desc") {
    sorted.sort(
      (a, b) =>
        b.readingTimeMinutes - a.readingTimeMinutes ||
        a.title.localeCompare(b.title)
    );
  } else if (sortMode === "title_asc") {
    sorted.sort((a, b) => a.title.localeCompare(b.title));
  } else if (sortMode === "title_desc") {
    sorted.sort((a, b) => b.title.localeCompare(a.title));
  } else if (sortMode === "author_asc") {
    sorted.sort(
      (a, b) =>
        getAuthorSortKey(a.author).localeCompare(getAuthorSortKey(b.author)) ||
        a.title.localeCompare(b.title)
    );
  } else if (sortMode === "author_desc") {
    sorted.sort(
      (a, b) =>
        getAuthorSortKey(b.author).localeCompare(getAuthorSortKey(a.author)) ||
        a.title.localeCompare(b.title)
    );
  }

  return sorted;
}

export function filterCatalogBooks(
  books: CatalogBook[],
  criteria: CatalogFilterCriteria
): CatalogBook[] {
  const q = criteria.query.trim().toLowerCase();
  const genres = criteria.genres.map((g) => g.toLowerCase());
  const moods = criteria.moods.map((m) => m.toLowerCase());
  const { matchMode } = criteria;

  return books.filter((book) => {
    if (q) {
      const matchesText =
        book.title.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        book.subjects.some((s) => s.toLowerCase().includes(q)) ||
        book.moods.some((m) => m.toLowerCase().includes(q));
      if (!matchesText) return false;
    }

    if (genres.length > 0) {
      const subjectSet = new Set(book.subjects.map((s) => s.toLowerCase()));
      const matchesGenres =
        matchMode === "all"
          ? genres.every((g) => subjectSet.has(g))
          : genres.some((g) => subjectSet.has(g));
      if (!matchesGenres) return false;
    }

    if (moods.length > 0) {
      const moodSet = new Set(book.moods.map((m) => m.toLowerCase()));
      const matchesMoods =
        matchMode === "all"
          ? moods.every((m) => moodSet.has(m))
          : moods.some((m) => moodSet.has(m));
      if (!matchesMoods) return false;
    }

    return true;
  });
}
