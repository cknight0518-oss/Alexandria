"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AudiobooksShelf } from "@/components/AudiobooksShelf";
import { BookCard } from "@/components/BookCard";
import { DeepStacksShelf } from "@/components/DeepStacksShelf";
import { audioEngine } from "@/lib/audio-engine";
import {
  filterCatalogBooks,
  sortCatalogBooks,
  type CatalogFacets,
  type FilterMatchMode,
  type SortMode,
} from "@/lib/catalog-utils";
import type { ReadingRoomFloor } from "@/components/LivingBookcase";
import type { CatalogBook } from "@/types/catalog";
import type { LibriVoxMatchMap } from "@/types/literature";
import type { LibraryState } from "@/types/state";

interface ActiveSearch {
  label: string;
  query: string;
  genres: string[];
  moods: string[];
  matchMode: FilterMatchMode;
  mode: "filter" | "tbr" | "sent";
}

function nextShuffleSeed(current: number): number {
  const candidate = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
  return candidate === current || candidate === 0 ? current + 1 : candidate;
}

function buildSearchLabel(
  query: string,
  genres: string[],
  moods: string[],
  matchMode: FilterMatchMode
): string {
  const parts: string[] = [];
  const joiner = matchMode === "all" ? " + " : ", ";
  if (query) parts.push(query);
  if (genres.length > 0) parts.push(genres.join(joiner));
  if (moods.length > 0) parts.push(moods.join(joiner));
  return parts.length > 0 ? parts.join(" · ") : "All Books";
}

interface LibraryConsoleProps {
  floor: ReadingRoomFloor;
  onChangeFloor: (floor: ReadingRoomFloor) => void;
  onEnterVista: () => void;
  books: CatalogBook[];
  librivoxMatches: LibriVoxMatchMap;
  facets: CatalogFacets;
  state: LibraryState;
  kindleConfigured: boolean;
  onStartSearchSequence: (resultCount: number) => void;
  onResetBookcase: () => void;
  onSelectBook: (book: CatalogBook) => void;
  onToggleTbr: (slug: string) => void;
  onSurpriseMe: () => void;
  onEditTastes: () => void;
  onOpenSettings: () => void;
  onStateUpdated: (nextState: LibraryState) => void;
}

const PAGE_SIZE = 48;

export function LibraryConsole({
  floor,
  onChangeFloor,
  onEnterVista,
  books,
  librivoxMatches,
  facets,
  state,
  kindleConfigured,
  onStartSearchSequence,
  onResetBookcase,
  onSelectBook,
  onToggleTbr,
  onSurpriseMe,
  onEditTastes,
  onOpenSettings,
  onStateUpdated,
}: LibraryConsoleProps) {
  const [inputValue, setInputValue] = useState("");
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [selectedMoods, setSelectedMoods] = useState<string[]>([]);
  const [matchMode, setMatchMode] = useState<FilterMatchMode>("any");
  const [activeSearch, setActiveSearch] = useState<ActiveSearch | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>("length_asc");
  const [shuffleSeed, setShuffleSeed] = useState<number>(1);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [recessing, setRecessing] = useState(false);
  const [cardsRevealed, setCardsRevealed] = useState(false);
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    };
  }, []);

  const tbrSet = useMemo(() => new Set(state.tbr), [state.tbr]);

  const computeMatches = (search: ActiveSearch): CatalogBook[] => {
    if (search.mode === "tbr") {
      return books.filter((b) => tbrSet.has(b.slug));
    }
    if (search.mode === "sent") {
      return books.filter((b) => Boolean(state.sent[b.slug]));
    }
    return filterCatalogBooks(books, {
      query: search.query,
      genres: search.genres,
      moods: search.moods,
      matchMode: search.matchMode,
    });
  };

  const hasActiveFilters =
    inputValue.trim().length > 0 ||
    selectedGenres.length > 0 ||
    selectedMoods.length > 0;

  const previewCount = useMemo(() => {
    if (!hasActiveFilters) return books.length;
    return filterCatalogBooks(books, {
      query: inputValue,
      genres: selectedGenres,
      moods: selectedMoods,
      matchMode,
    }).length;
  }, [books, hasActiveFilters, inputValue, selectedGenres, selectedMoods, matchMode]);

  const results = useMemo(() => {
    if (!activeSearch) return [];
    const matched = computeMatches(activeSearch);
    return sortCatalogBooks(matched, sortMode, shuffleSeed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSearch, books, sortMode, shuffleSeed, tbrSet, state.sent]);

  const toggleGenre = (genre: string) => {
    audioEngine.playClick();
    setSelectedGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre]
    );
  };

  const toggleMood = (mood: string) => {
    audioEngine.playClick();
    setSelectedMoods((prev) =>
      prev.includes(mood) ? prev.filter((m) => m !== mood) : [...prev, mood]
    );
  };

  const handleClearFilters = () => {
    audioEngine.playClick();
    setInputValue("");
    setSelectedGenres([]);
    setSelectedMoods([]);
  };

  const handleShuffle = () => {
    audioEngine.playClick();
    setSortMode("random");
    setShuffleSeed((prev) => nextShuffleSeed(prev));
    setVisibleCount(PAGE_SIZE);
  };

  const executeSearch = (search: ActiveSearch) => {
    if (revealTimerRef.current) {
      clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }

    audioEngine.playWhoosh();
    setRecessing(false);
    setVisibleCount(PAGE_SIZE);
    setActiveSearch(search);

    const matchedCount = computeMatches(search).length;
    onStartSearchSequence(matchedCount);

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      setCardsRevealed(true);
      return;
    }

    // Hold cards off-stage while the bookcase zooms (~520ms) and spines
    // illuminate brightly for a beat and a half (~1050ms) before emerging.
    setCardsRevealed(false);
    revealTimerRef.current = setTimeout(() => {
      setCardsRevealed(true);
    }, 1580);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    executeSearch({
      label: buildSearchLabel(trimmed, selectedGenres, selectedMoods, matchMode),
      query: trimmed,
      genres: [...selectedGenres],
      moods: [...selectedMoods],
      matchMode,
      mode: "filter",
    });
  };

  const handleSearchAgain = () => {
    if (revealTimerRef.current) {
      clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    audioEngine.playClick();
    setRecessing(true);
    setTimeout(() => {
      setActiveSearch(null);
      setCardsRevealed(false);
      setRecessing(false);
      onResetBookcase();
    }, 200);
  };

  // Build genre chips from saved tastes + all real collection genres
  const quickGenres = useMemo(() => {
    const preferred = state.tastes.genres;
    const fallback = facets.genres
      .map((g) => g.label)
      .filter((g) => !preferred.includes(g));
    return [...preferred, ...fallback];
  }, [state.tastes.genres, facets.genres]);

  const quickMoods = useMemo(() => {
    const preferred = state.tastes.moods;
    const fallback = facets.moods
      .map((m) => m.label)
      .filter((m) => !preferred.includes(m));
    return [...preferred, ...fallback];
  }, [state.tastes.moods, facets.moods]);

  const renderShelfTabs = () => (
    <div
      className="mx-auto mb-4 flex w-fit flex-wrap items-center justify-center gap-1.5 border-2 border-[#9C7828]/80 bg-[#18110D]/92 p-1 shadow-[0_4px_18px_rgba(0,0,0,0.65)]"
      role="tablist"
      aria-label="Reading Room Floors"
    >
      {(
        [
          { id: "audiobooks", label: "↑ 🎧 LOFT AUDIOBOOKS" },
          { id: "curated", label: `📖 MAIN FLOOR (${books.length.toLocaleString()})` },
          { id: "deep_stacks", label: "↓ 🏛️ DEEP STACKS (70K+)" },
        ] as const
      ).map((tab) => {
        const active = floor === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              if (floor !== tab.id) {
                onChangeFloor(tab.id);
              }
            }}
            className={`px-3 py-1.5 font-pixel text-[8px] transition-colors sm:text-[9px] ${
              active
                ? tab.id === "deep_stacks"
                  ? "bg-[#4596AD] text-[#070B12]"
                  : "bg-[#9C7828] text-[#120D0A]"
                : "text-[#B8A88A] hover:bg-[#2A1B12] hover:text-[#F4C44E]"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );

  if (floor === "deep_stacks") {
    return (
      <div className="mx-auto w-full max-w-6xl">
        {renderShelfTabs()}
        <DeepStacksShelf
          standardBooks={books}
          state={state}
          kindleConfigured={kindleConfigured}
          onStartSearchSequence={onStartSearchSequence}
          onResetBookcase={onResetBookcase}
          onToggleTbr={onToggleTbr}
          onOpenSettings={onOpenSettings}
          onStateUpdated={onStateUpdated}
          onSelectStandardBook={(book) => {
            onChangeFloor("curated");
            onSelectBook(book);
          }}
        />
      </div>
    );
  }

  if (floor === "audiobooks") {
    return (
      <div className="mx-auto w-full max-w-6xl">
        {renderShelfTabs()}
        <AudiobooksShelf
          onStartSearchSequence={onStartSearchSequence}
          onResetBookcase={onResetBookcase}
          onEnterVista={onEnterVista}
        />
      </div>
    );
  }

  // Collapsed Pill Bar + Shelf-Emerging Cards
  if (activeSearch) {
    const visibleBooks = results.slice(0, visibleCount);
    return (
      <div className="mx-auto w-full max-w-6xl space-y-5">
        {renderShelfTabs()}
        {/* Slim single-line collapsed search pill */}
        <div className="pixel-panel flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <p className="text-xs text-[#F5EBD6] sm:text-sm">
            Showing{" "}
            <strong className="text-[#F4C44E]">
              {results.length.toLocaleString()}
            </strong>{" "}
            {results.length === 1 ? "book" : "books"} for{" "}
            <span className="text-[#F4C44E]">&lsquo;{activeSearch.label}&rsquo;</span>
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {/* Client-side Sort control */}
            <label className="flex items-center gap-1.5 text-xs text-[#B8A88A]">
              <span className="hidden sm:inline">Sort:</span>
              <select
                aria-label="Sort results"
                value={sortMode}
                onChange={(e) => {
                  const nextMode = e.target.value as SortMode;
                  audioEngine.playClick();
                  setSortMode(nextMode);
                  if (nextMode === "random") {
                    setShuffleSeed((prev) => nextShuffleSeed(prev));
                    setVisibleCount(PAGE_SIZE);
                  }
                }}
                className="border border-[#9C7828] bg-[#120D0A] px-2 py-1 text-xs text-[#F5EBD6] focus:border-[#F4C44E] focus:outline-none"
              >
                <option value="length_asc">Length (Shortest)</option>
                <option value="length_desc">Length (Longest)</option>
                <option value="title_asc">Title (A–Z)</option>
                <option value="title_desc">Title (Z–A)</option>
                <option value="author_asc">Author (A–Z)</option>
                <option value="author_desc">Author (Z–A)</option>
                <option value="random">Random (Shuffled)</option>
              </select>
            </label>

            <button
              type="button"
              onClick={handleShuffle}
              title="Shuffle results randomly"
              className={`pixel-btn px-3 py-1.5 font-pixel text-[9px] ${
                sortMode === "random"
                  ? "bg-[#9C7828] text-[#120D0A]"
                  : "bg-[#2A1B12] text-[#F4C44E]"
              }`}
            >
              🔀 SHUFFLE
            </button>

            <button
              type="button"
              onClick={handleSearchAgain}
              className="pixel-btn bg-[#2A1B12] px-3 py-1.5 font-pixel text-[9px] text-[#F5EBD6]"
            >
              🔍 SEARCH AGAIN
            </button>

            <button
              type="button"
              onClick={onSurpriseMe}
              className="pixel-btn bg-[#472E1E] px-3 py-1.5 font-pixel text-[9px] text-[#F4C44E]"
            >
              ✨ SURPRISE ME
            </button>
          </div>
        </div>

        {/* Shelf-Emerging Book Cards (appear after zoom + 1.5-beat spine illumination) */}
        {!cardsRevealed ? (
          <div className="flex min-h-[220px] items-center justify-center">
            <p className="border border-[#9C7828]/80 bg-[#18110D]/80 px-4 py-2 font-pixel text-[9px] tracking-wider text-[#F4C44E]">
              ILLUMINATING THE SHELVES...
            </p>
          </div>
        ) : results.length === 0 ? (
          <div className="pixel-panel mx-auto max-w-md p-8 text-center">
            <p className="font-pixel text-xs text-[#F4C44E]">
              NO TOMES FOUND
            </p>
            <p className="mt-3 text-sm text-[#B8A88A]">
              Try another title, author, genre, or let the shelves surprise you.
            </p>
            <button
              type="button"
              onClick={handleSearchAgain}
              className="pixel-btn mt-5 bg-[#2A1B12] px-4 py-2.5 font-pixel text-[10px] text-[#F5EBD6]"
            >
              SEARCH AGAIN
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {visibleBooks.map((book, idx) => (
                <BookCard
                  key={book.slug}
                  book={book}
                  index={idx}
                  inTbr={tbrSet.has(book.slug)}
                  sentRecord={state.sent[book.slug]}
                  hasAudiobook={Boolean(librivoxMatches[book.slug])}
                  recessing={recessing}
                  onSelect={onSelectBook}
                  onToggleTbr={onToggleTbr}
                />
              ))}
            </div>

            {visibleCount < results.length && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    setVisibleCount((c) => c + PAGE_SIZE);
                  }}
                  className="pixel-btn bg-[#2A1B12] px-5 py-2.5 font-pixel text-[10px] text-[#F4C44E]"
                >
                  LOAD MORE ({results.length - visibleCount} REMAINING)
                </button>
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  // Expanded Search Console
  return (
    <div className="mx-auto w-full max-w-6xl">
      {renderShelfTabs()}
      <section className="pixel-panel mx-auto w-full max-w-2xl p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-pixel text-[9px] text-[#F4C44E]">
            {books.length.toLocaleString()} PUBLIC-DOMAIN VOLUMES READY
          </p>
          <h1 className="mt-1.5 font-pixel text-xs text-[#F5EBD6] sm:text-sm">
            SEARCH THE ARCHIVES
          </h1>
        </div>
        <button
          type="button"
          onClick={onEditTastes}
          className="border border-[#472E1E] bg-[#1C120B] px-2.5 py-1 text-xs text-[#B8A88A] hover:border-[#9C7828] hover:text-[#F4C44E]"
        >
          ✎ Edit Tastes
        </button>
      </div>

      {/* Search Form */}
      <form
        onSubmit={handleFormSubmit}
        className="mt-4 flex flex-col gap-2.5 sm:flex-row"
      >
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder="Search title, author, genre, or mood (e.g. Hemingway, Mystery)..."
          className="flex-1 border-2 border-[#9C7828] bg-[#120D0A] px-3.5 py-2.5 text-sm text-[#F5EBD6] placeholder-[#B8A88A]/55 focus:border-[#F4C44E] focus:outline-none"
        />
        <button
          type="submit"
          className="pixel-btn bg-[#9E2A2B] px-5 py-2.5 font-pixel text-[10px] text-[#F5EBD6]"
        >
          {hasActiveFilters
            ? `SEARCH (${previewCount.toLocaleString()})`
            : "SEARCH"}
        </button>
      </form>

      {/* Primary Action Strip: Surprise Me + Personal Lists */}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onSurpriseMe}
          className="pixel-btn bg-[#472E1E] px-4 py-2 font-pixel text-[10px] text-[#F4C44E]"
        >
          ✨ SURPRISE ME
        </button>

        {state.tbr.length > 0 && (
          <button
            type="button"
            onClick={() =>
              executeSearch({
                label: "My TBR Shelf",
                query: "",
                genres: [],
                moods: [],
                matchMode: "any",
                mode: "tbr",
              })
            }
            className="pixel-btn bg-[#1C120B] px-3 py-2 font-pixel text-[9px] text-[#F4C44E]"
          >
            ★ TBR ({state.tbr.length})
          </button>
        )}

        {Object.keys(state.sent).length > 0 && (
          <button
            type="button"
            onClick={() =>
              executeSearch({
                label: "Sent History",
                query: "",
                genres: [],
                moods: [],
                matchMode: "any",
                mode: "sent",
              })
            }
            className="pixel-btn bg-[#1C120B] px-3 py-2 font-pixel text-[9px] text-[#74C69D]"
          >
            ✓ SENT ({Object.keys(state.sent).length})
          </button>
        )}
      </div>

      {/* Multi-Select Genres & Moods + Any/All Toggle */}
      <div className="mt-5 border-t border-[#472E1E] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-pixel text-[8px] text-[#B8A88A]">
            GENRES
            {selectedGenres.length > 0 && (
              <span className="ml-1.5 text-[#F4C44E]">
                ({selectedGenres.length} SELECTED)
              </span>
            )}
          </p>

          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="text-xs text-[#B8A88A] underline decoration-[#472E1E] underline-offset-2 transition-colors hover:text-[#F4C44E]"
              >
                Clear
              </button>
            )}

            <div
              className="flex items-center gap-1 border border-[#472E1E] bg-[#120D0A] p-0.5"
              role="group"
              aria-label="Filter match mode"
            >
              <span className="px-1.5 text-[10px] text-[#B8A88A]">Match:</span>
              <button
                type="button"
                aria-pressed={matchMode === "any"}
                onClick={() => {
                  audioEngine.playClick();
                  setMatchMode("any");
                }}
                className={`px-2 py-0.5 font-pixel text-[8px] transition-colors ${
                  matchMode === "any"
                    ? "bg-[#9C7828] text-[#120D0A]"
                    : "text-[#B8A88A] hover:text-[#F5EBD6]"
                }`}
              >
                ANY
              </button>
              <button
                type="button"
                aria-pressed={matchMode === "all"}
                onClick={() => {
                  audioEngine.playClick();
                  setMatchMode("all");
                }}
                className={`px-2 py-0.5 font-pixel text-[8px] transition-colors ${
                  matchMode === "all"
                    ? "bg-[#9C7828] text-[#120D0A]"
                    : "text-[#B8A88A] hover:text-[#F5EBD6]"
                }`}
              >
                ALL
              </button>
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {quickGenres.map((genre) => {
            const active = selectedGenres.includes(genre);
            return (
              <button
                key={genre}
                type="button"
                aria-pressed={active}
                onClick={() => toggleGenre(genre)}
                className={`border px-2.5 py-1 text-xs transition-colors ${
                  active
                    ? "border-[#F4C44E] bg-[#472E1E] text-[#F4C44E] shadow-[inset_0_0_0_1px_rgba(244,196,78,0.35)]"
                    : "border-[#472E1E] bg-[#1C120B] text-[#F5EBD6] hover:border-[#F4C44E] hover:text-[#F4C44E]"
                }`}
              >
                {active ? `✓ ${genre}` : genre}
              </button>
            );
          })}
        </div>
      </div>

      {/* Multi-Select Moods */}
      <div className="mt-4">
        <p className="font-pixel text-[8px] text-[#B8A88A]">
          MOODS
          {selectedMoods.length > 0 && (
            <span className="ml-1.5 text-[#F4C44E]">
              ({selectedMoods.length} SELECTED)
            </span>
          )}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {quickMoods.map((mood) => {
            const active = selectedMoods.includes(mood);
            return (
              <button
                key={mood}
                type="button"
                aria-pressed={active}
                onClick={() => toggleMood(mood)}
                className={`border px-2.5 py-1 text-xs transition-colors ${
                  active
                    ? "border-[#F4C44E] bg-[#9E2A2B] text-[#F5EBD6] shadow-[inset_0_0_0_1px_rgba(244,196,78,0.45)]"
                    : "border-[#472E1E] bg-[#18110D] text-[#F4C44E] hover:border-[#F4C44E] hover:bg-[#2A1B12]"
                }`}
              >
                {active ? `✓ ${mood}` : mood}
              </button>
            );
          })}
        </div>
      </div>
      </section>
    </div>
  );
}
