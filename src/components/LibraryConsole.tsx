"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BookCard } from "@/components/BookCard";
import { audioEngine } from "@/lib/audio-engine";
import type { CatalogFacets } from "@/lib/catalog-utils";
import type { CatalogBook } from "@/types/catalog";
import type { LibraryState } from "@/types/state";

type SortMode = "length_asc" | "length_desc" | "alpha";

interface ActiveSearch {
  label: string;
  query: string;
  mode: "text" | "subject" | "mood" | "tbr" | "sent";
}

interface LibraryConsoleProps {
  books: CatalogBook[];
  facets: CatalogFacets;
  state: LibraryState;
  onStartSearchSequence: (resultCount: number) => void;
  onResetBookcase: () => void;
  onSelectBook: (book: CatalogBook) => void;
  onToggleTbr: (slug: string) => void;
  onSurpriseMe: () => void;
  onEditTastes: () => void;
}

const PAGE_SIZE = 48;

export function LibraryConsole({
  books,
  facets,
  state,
  onStartSearchSequence,
  onResetBookcase,
  onSelectBook,
  onToggleTbr,
  onSurpriseMe,
  onEditTastes,
}: LibraryConsoleProps) {
  const [inputValue, setInputValue] = useState("");
  const [activeSearch, setActiveSearch] = useState<ActiveSearch | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>("length_asc");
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
    const q = search.query.trim().toLowerCase();
    let list: CatalogBook[];

    if (search.mode === "tbr") {
      list = books.filter((b) => tbrSet.has(b.slug));
    } else if (search.mode === "sent") {
      list = books.filter((b) => Boolean(state.sent[b.slug]));
    } else if (search.mode === "subject") {
      list = books.filter((b) =>
        b.subjects.some((s) => s.toLowerCase() === q)
      );
    } else if (search.mode === "mood") {
      list = books.filter((b) => b.moods.some((m) => m.toLowerCase() === q));
    } else if (!q) {
      list = books;
    } else {
      list = books.filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          b.subjects.some((s) => s.toLowerCase().includes(q)) ||
          b.moods.some((m) => m.toLowerCase().includes(q))
      );
    }

    return list;
  };

  const results = useMemo(() => {
    if (!activeSearch) return [];
    const matched = computeMatches(activeSearch);
    const sorted = [...matched];

    if (sortMode === "length_asc") {
      sorted.sort((a, b) => a.readingTimeMinutes - b.readingTimeMinutes);
    } else if (sortMode === "length_desc") {
      sorted.sort((a, b) => b.readingTimeMinutes - a.readingTimeMinutes);
    } else {
      sorted.sort((a, b) => a.title.localeCompare(b.title));
    }

    return sorted;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSearch, books, sortMode, tbrSet, state.sent]);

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
      label: trimmed ? trimmed : "All Books",
      query: trimmed,
      mode: "text",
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

  // Build quick-jump chips from saved tastes + top real collection genres
  const quickGenres = useMemo(() => {
    const preferred = state.tastes.genres.slice(0, 6);
    const fallback = facets.genres
      .map((g) => g.label)
      .filter((g) => !preferred.includes(g));
    return [...preferred, ...fallback].slice(0, 10);
  }, [state.tastes.genres, facets.genres]);

  const quickMoods = useMemo(() => {
    const preferred = state.tastes.moods;
    const fallback = facets.moods
      .map((m) => m.label)
      .filter((m) => !preferred.includes(m));
    return [...preferred, ...fallback].slice(0, 12);
  }, [state.tastes.moods, facets.moods]);

  // Collapsed Pill Bar + Shelf-Emerging Cards
  if (activeSearch) {
    const visibleBooks = results.slice(0, visibleCount);
    return (
      <div className="mx-auto w-full max-w-6xl space-y-5">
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
                value={sortMode}
                onChange={(e) => {
                  audioEngine.playClick();
                  setSortMode(e.target.value as SortMode);
                }}
                className="border border-[#9C7828] bg-[#120D0A] px-2 py-1 text-xs text-[#F5EBD6] focus:border-[#F4C44E] focus:outline-none"
              >
                <option value="length_asc">Length (Shortest)</option>
                <option value="length_desc">Length (Longest)</option>
                <option value="alpha">A–Z</option>
              </select>
            </label>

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
          SEARCH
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
                mode: "sent",
              })
            }
            className="pixel-btn bg-[#1C120B] px-3 py-2 font-pixel text-[9px] text-[#74C69D]"
          >
            ✓ SENT ({Object.keys(state.sent).length})
          </button>
        )}
      </div>

      {/* Dynamic Quick-Jump Genres from Real Collection */}
      <div className="mt-5 border-t border-[#472E1E] pt-4">
        <p className="font-pixel text-[8px] text-[#B8A88A]">
          QUICK-JUMP GENRES
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {quickGenres.map((genre) => (
            <button
              key={genre}
              type="button"
              onClick={() =>
                executeSearch({
                  label: genre,
                  query: genre,
                  mode: "subject",
                })
              }
              className="border border-[#472E1E] bg-[#1C120B] px-2.5 py-1 text-xs text-[#F5EBD6] transition-colors hover:border-[#F4C44E] hover:text-[#F4C44E]"
            >
              {genre}
            </button>
          ))}
        </div>
      </div>

      {/* Quick-Jump Moods */}
      <div className="mt-4">
        <p className="font-pixel text-[8px] text-[#B8A88A]">MOODS</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {quickMoods.map((mood) => (
            <button
              key={mood}
              type="button"
              onClick={() =>
                executeSearch({
                  label: mood,
                  query: mood,
                  mode: "mood",
                })
              }
              className="border border-[#472E1E] bg-[#18110D] px-2.5 py-1 text-xs text-[#F4C44E] transition-colors hover:border-[#F4C44E] hover:bg-[#2A1B12]"
            >
              {mood}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
