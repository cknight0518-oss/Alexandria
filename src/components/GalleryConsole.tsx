"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArtRevealOverlay } from "@/components/ArtRevealOverlay";
import { ArtworkDetailModal } from "@/components/ArtworkDetailModal";
import { audioEngine } from "@/lib/audio-engine";
import {
  ART_MEDIUM_CATEGORIES,
  ART_MOVEMENTS,
  ART_SUBJECTS,
  type ArtHighlightsCatalog,
  type ArtSearchResponse,
  type ArtworkItem,
} from "@/types/art";
import type { LibraryState, PatchStateInput } from "@/types/state";

let cachedHighlights: ArtHighlightsCatalog | null = null;
let inFlightHighlights: Promise<ArtHighlightsCatalog> | null = null;

async function loadArtHighlightsOnce(): Promise<ArtHighlightsCatalog> {
  if (cachedHighlights) return cachedHighlights;
  if (!inFlightHighlights) {
    inFlightHighlights = fetch("/data/art-highlights.json", {
      method: "GET",
      cache: "default",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as ArtHighlightsCatalog;
        cachedHighlights = data;
        return data;
      })
      .finally(() => {
        inFlightHighlights = null;
      });
  }
  return inFlightHighlights;
}

type GalleryMode = "highlights" | "live" | "saved";

interface GalleryConsoleProps {
  state: LibraryState;
  onPatchState: (patch: PatchStateInput) => Promise<LibraryState>;
  onStartSearchSequence: (resultCount: number) => void;
  onStartArtSurprise: () => void;
  onEndArtSurprise: () => void;
  onResetGallery: () => void;
  onEditArtTastes: () => void;
}

const PAGE_SIZE = 36;

export function GalleryConsole({
  state,
  onPatchState,
  onStartSearchSequence,
  onStartArtSurprise,
  onEndArtSurprise,
  onResetGallery,
  onEditArtTastes,
}: GalleryConsoleProps) {
  const [highlights, setHighlights] = useState<ArtworkItem[]>(
    cachedHighlights?.artworks ?? []
  );
  const [loadingHighlights, setLoadingHighlights] = useState(!cachedHighlights);
  const [mode, setMode] = useState<GalleryMode>("highlights");

  const [query, setQuery] = useState("");
  const [selectedMedium, setSelectedMedium] = useState<string>("");
  const [selectedMovement, setSelectedMovement] = useState<string>("");
  const [selectedSubject, setSelectedSubject] = useState<string>("");

  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const [displayedArt, setDisplayedArt] = useState<ArtworkItem[]>([]);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [livePage, setLivePage] = useState(1);
  const [liveHasNext, setLiveHasNext] = useState(false);

  const [cardsRevealed, setCardsRevealed] = useState(false);
  const [selectedArtwork, setSelectedArtwork] = useState<ArtworkItem | null>(
    null
  );
  const [revealArtwork, setRevealArtwork] = useState<ArtworkItem | null>(null);
  const [selectedExhibitId, setSelectedExhibitId] = useState<string>("__fav__");

  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const surpriseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Lazy-load art-highlights.json only when entering The Gallery
  useEffect(() => {
    if (cachedHighlights) return;
    let active = true;
    loadArtHighlightsOnce()
      .then((cat) => {
        if (!active) return;
        setHighlights(cat.artworks);
        setLoadingHighlights(false);
      })
      .catch(() => {
        if (active) setLoadingHighlights(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
      if (surpriseTimerRef.current) clearTimeout(surpriseTimerRef.current);
    };
  }, []);

  const savedArtIds = useMemo(
    () => new Set(state.savedArt.map((s) => s.id)),
    [state.savedArt]
  );

  const triggerReveal = useCallback(
    (count: number) => {
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
      audioEngine.playWhoosh();
      onStartSearchSequence(count);
      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (prefersReduced) {
        setCardsRevealed(true);
      } else {
        setCardsRevealed(false);
        revealTimerRef.current = setTimeout(() => {
          setCardsRevealed(true);
        }, 920);
      }
    },
    [onStartSearchSequence]
  );

  const runHighlightsSearch = useCallback(
    (q: string, medium: string, movement: string, subject: string) => {
      const needle = q.trim().toLowerCase();
      const matched = highlights.filter((art) => {
        if (medium && art.mediumCategory !== medium) return false;
        if (movement && art.movement !== movement) return false;
        if (subject && !art.subjects.includes(subject)) return false;
        if (needle) {
          const hay = `${art.title} ${art.artist} ${art.mediumDetail} ${art.movement ?? ""} ${art.subjects.join(" ")} ${art.culture ?? ""}`.toLowerCase();
          return hay.includes(needle);
        }
        return true;
      });

      const parts = [q.trim(), medium, movement, subject].filter(Boolean);
      setActiveLabel(parts.length > 0 ? parts.join(" · ") : "Curated Fine Art");
      setDisplayedArt(matched);
      setVisibleCount(PAGE_SIZE);
      triggerReveal(matched.length);
    },
    [highlights, triggerReveal]
  );

  const runLiveSearch = useCallback(
    async (q: string, medium: string, pageNum: number) => {
      setLiveLoading(true);
      setLiveError(null);
      const label = [q.trim(), medium].filter(Boolean).join(" · ") || "Fine Art";
      setActiveLabel(`Deep Archives: ${label}`);
      triggerReveal(20);

      try {
        const params = new URLSearchParams({ page: String(pageNum) });
        if (q.trim()) params.set("q", q.trim());
        if (medium) params.set("medium", medium);

        const res = await fetch(`/api/v2/art/search?${params.toString()}`, {
          credentials: "same-origin",
        });
        const body = (await res.json().catch(() => null)) as
          | ArtSearchResponse
          | { error?: { message?: string } }
          | null;

        if (!res.ok) {
          throw new Error(
            (body && "error" in body ? body.error?.message : undefined) ??
              "Live museum search failed."
          );
        }
        const parsed = body as ArtSearchResponse;
        setDisplayedArt(parsed.artworks);
        setLivePage(parsed.page);
        setLiveHasNext(parsed.hasNext);
      } catch (err) {
        setLiveError(
          err instanceof Error ? err.message : "Could not reach museum APIs."
        );
      } finally {
        setLiveLoading(false);
      }
    },
    [triggerReveal]
  );

  const handleSurpriseMe = () => {
    if (highlights.length === 0) return;
    if (surpriseTimerRef.current) clearTimeout(surpriseTimerRef.current);

    const tastes = state.artTastes;
    const preferred = highlights.filter((art) => {
      if (!tastes) return true;
      const mMatch =
        tastes.mediums.length === 0 ||
        tastes.mediums.includes(art.mediumCategory);
      const mvMatch =
        tastes.movements.length === 0 ||
        (art.movement && tastes.movements.includes(art.movement));
      const sMatch =
        tastes.subjects.length === 0 ||
        art.subjects.some((s) => tastes.subjects.includes(s));
      return mMatch && (mvMatch || sMatch);
    });
    const pool = preferred.length > 0 ? preferred : highlights;
    const pick = pool[Math.floor(Math.random() * pool.length)];

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      setSelectedArtwork(pick);
      return;
    }

    setSelectedArtwork(null);
    setRevealArtwork(null);
    onStartArtSurprise();

    // Let the gallery glide + single hero gold frame spotlight brightly,
    // then unveil the masterpiece behind parting crimson velvet curtains!
    surpriseTimerRef.current = setTimeout(() => {
      setRevealArtwork(pick);
    }, 1550);
  };

  const handleArtRevealComplete = useCallback(
    (art: ArtworkItem) => {
      if (surpriseTimerRef.current) clearTimeout(surpriseTimerRef.current);
      setRevealArtwork(null);
      onEndArtSurprise();
      setSelectedArtwork(art);
    },
    [onEndArtSurprise]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "live") {
      void runLiveSearch(query, selectedMedium, 1);
    } else {
      runHighlightsSearch(query, selectedMedium, selectedMovement, selectedSubject);
    }
  };

  const handleSearchAgain = () => {
    audioEngine.playClick();
    setActiveLabel(null);
    setDisplayedArt([]);
    setLiveError(null);
    setCardsRevealed(false);
    onResetGallery();
  };

  const renderModeTabs = () => (
    <div
      className="mx-auto mb-4 flex w-fit flex-wrap items-center justify-center gap-1.5 border-2 border-[#9C7828]/80 bg-[#1B080D]/92 p-1 shadow-[0_4px_18px_rgba(0,0,0,0.7)]"
      role="tablist"
      aria-label="Gallery Modes"
    >
      {(
        [
          {
            id: "highlights",
            label: `🖼️ HIGHLIGHTS (${highlights.length.toLocaleString()})`,
          },
          { id: "live", label: "🏛️ MUSEUM VAULTS (LIVE)" },
          {
            id: "saved",
            label: `★ MY EXHIBITS (${state.savedArt.length})`,
          },
        ] as const
      ).map((tab) => {
        const active = mode === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              audioEngine.playClick();
              setMode(tab.id);
              setActiveLabel(null);
              setDisplayedArt([]);
              setLiveError(null);
            }}
            className={`px-3 py-1.5 font-pixel text-[8px] transition-colors sm:text-[9px] ${
              active
                ? "bg-[#9C7828] text-[#120D0A]"
                : "text-[#B8A88A] hover:bg-[#3A141E] hover:text-[#F4C44E]"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );

  // Personal Exhibits & Saved Favorites View (instant from embedded snapshots!)
  if (mode === "saved") {
    const exhibitEntries = Object.entries(state.exhibits);
    const activeSnapshots =
      selectedExhibitId === "__fav__"
        ? state.savedArt
        : state.exhibits[selectedExhibitId]?.items ?? [];

    return (
      <div className="mx-auto w-full max-w-6xl space-y-5">
        {renderModeTabs()}
        <section className="pixel-panel mx-auto w-full max-w-4xl border-[#9C7828] bg-[#1B080D]/92 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-pixel text-[9px] text-[#F4C44E]">
                PERSONAL CURATION · STORED IN GOOGLE DRIVE
              </p>
              <h2 className="mt-1 font-pixel text-xs text-[#F5EBD6]">
                MY ART EXHIBITS
              </h2>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedExhibitId("__fav__")}
                className={`border px-2.5 py-1 text-xs ${
                  selectedExhibitId === "__fav__"
                    ? "border-[#F4C44E] bg-[#4A1C26] text-[#F4C44E]"
                    : "border-[#4A1C26] bg-[#120609] text-[#B8A88A]"
                }`}
              >
                ★ Favorites ({state.savedArt.length})
              </button>
              {exhibitEntries.map(([id, ex]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedExhibitId(id)}
                  className={`border px-2.5 py-1 text-xs ${
                    selectedExhibitId === id
                      ? "border-[#F4C44E] bg-[#4A1C26] text-[#F4C44E]"
                      : "border-[#4A1C26] bg-[#120609] text-[#B8A88A]"
                  }`}
                >
                  🖼️ {ex.name} ({ex.items.length})
                </button>
              ))}
            </div>
          </div>

          {activeSnapshots.length === 0 ? (
            <p className="mt-6 text-center text-sm text-[#B8A88A]">
              No artworks saved in this exhibit yet. Open any painting, print,
              photograph, or sculpture to add it!
            </p>
          ) : (
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {activeSnapshots.map((snap) => {
                const fullMatch = highlights.find((h) => h.id === snap.id);
                return (
                  <article
                    key={snap.id}
                    className="pixel-panel group overflow-hidden border-[#9C7828]/75 bg-[#120609] transition-transform hover:-translate-y-1 hover:border-[#F4C44E]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playClick();
                        setSelectedArtwork(
                          fullMatch ?? {
                            id: snap.id,
                            source: snap.id.startsWith("aic:") ? "aic" : "cma",
                            museum: snap.id.startsWith("aic:")
                              ? "Art Institute of Chicago"
                              : "Cleveland Museum of Art",
                            title: snap.title,
                            artist: snap.creator,
                            dateDisplay: "",
                            mediumCategory: "Paintings",
                            mediumDetail: "Fine Art",
                            subjects: [],
                            thumbUrl: snap.thumbUrl || "",
                            imageUrl: snap.thumbUrl || "",
                            downloadUrl: snap.thumbUrl || "",
                            museumUrl: snap.sourceUrl,
                          }
                        );
                      }}
                      className="block w-full text-left"
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden border-b-2 border-[#4A1C26] bg-[#0B0305]">
                        {snap.thumbUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={snap.thumbUrl}
                            alt={snap.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                      <div className="p-2.5">
                        <h3 className="line-clamp-2 text-xs font-semibold text-[#F5EBD6] group-hover:text-[#F4C44E]">
                          {snap.title}
                        </h3>
                        <p className="mt-0.5 line-clamp-1 text-[11px] text-[#B8A88A]">
                          {snap.creator}
                        </p>
                      </div>
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <ArtworkDetailModal
          artwork={selectedArtwork}
          state={state}
          onClose={() => setSelectedArtwork(null)}
          onPatchState={onPatchState}
        />
      </div>
    );
  }

  // Collapsed Gallery Results View
  if (activeLabel) {
    const visibleItems = displayedArt.slice(0, visibleCount);
    return (
      <div className="mx-auto w-full max-w-6xl space-y-5">
        {renderModeTabs()}

        <div className="pixel-panel flex flex-wrap items-center justify-between gap-3 border-[#9C7828] bg-[#1B080D]/92 px-4 py-2.5">
          <p className="text-xs text-[#F5EBD6] sm:text-sm">
            {liveLoading ? (
              <span className="text-[#F4C44E]">Searching museum vaults…</span>
            ) : (
              <>
                Showing{" "}
                <strong className="text-[#F4C44E]">
                  {displayedArt.length.toLocaleString()}
                </strong>{" "}
                fine art {displayedArt.length === 1 ? "work" : "works"} for{" "}
                <span className="text-[#F4C44E]">&lsquo;{activeLabel}&rsquo;</span>
              </>
            )}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSearchAgain}
              className="pixel-btn bg-[#2A141A] px-3 py-1.5 font-pixel text-[9px] text-[#F5EBD6]"
            >
              🔍 SEARCH AGAIN
            </button>
            <button
              type="button"
              onClick={handleSurpriseMe}
              className="pixel-btn bg-[#5C1F2B] px-3 py-1.5 font-pixel text-[9px] text-[#F4C44E]"
            >
              ✨ SURPRISE ME
            </button>
          </div>
        </div>

        {liveError ? (
          <div className="pixel-panel mx-auto max-w-md bg-[#1B080D]/92 p-6 text-center">
            <p className="font-pixel text-[10px] text-[#F4C44E]">
              MUSEUM VAULT UNAVAILABLE
            </p>
            <p className="mt-2 text-xs text-[#B8A88A]">{liveError}</p>
            <button
              type="button"
              onClick={handleSearchAgain}
              className="pixel-btn mt-4 bg-[#2A141A] px-4 py-2 font-pixel text-[9px] text-[#F5EBD6]"
            >
              SEARCH AGAIN
            </button>
          </div>
        ) : !cardsRevealed || liveLoading ? (
          <div className="flex min-h-[220px] items-center justify-center">
            <p className="border border-[#9C7828]/80 bg-[#1B080D]/88 px-4 py-2 font-pixel text-[9px] tracking-wider text-[#F4C44E]">
              ILLUMINATING THE GALLERY WALLS...
            </p>
          </div>
        ) : displayedArt.length === 0 ? (
          <div className="pixel-panel mx-auto max-w-md bg-[#1B080D]/92 p-6 text-center">
            <p className="font-pixel text-[10px] text-[#F4C44E]">
              NO ARTWORKS FOUND
            </p>
            <p className="mt-2 text-xs text-[#B8A88A]">
              Try another artist, movement, or switch to Museum Vaults (Live) to
              search the broader collections.
            </p>
            <button
              type="button"
              onClick={handleSearchAgain}
              className="pixel-btn mt-4 bg-[#2A141A] px-4 py-2 font-pixel text-[9px] text-[#F5EBD6]"
            >
              SEARCH AGAIN
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {visibleItems.map((art, idx) => {
                const isFav = savedArtIds.has(art.id);
                const staggerMs = Math.min(idx, 18) * 32;
                return (
                  <article
                    key={art.id}
                    className="pixel-panel animate-shelf-emerge group relative flex flex-col overflow-hidden border-[#9C7828]/85 bg-[#16070B]/94 transition-all duration-200 hover:-translate-y-1 hover:border-[#F4C44E]"
                    style={{ animationDelay: `${staggerMs}ms` }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playClick();
                        setSelectedArtwork(art);
                      }}
                      className="flex flex-1 flex-col text-left focus:outline-none"
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden border-b-2 border-[#4A1C26] bg-[#0B0305] p-1.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={art.thumbUrl}
                          alt={`${art.title} by ${art.artist}`}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="h-full w-full border border-[#9C7828]/60 object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                        />
                        <span className="absolute bottom-2.5 left-2.5 border border-[#9C7828]/80 bg-[#120609]/90 px-1.5 py-0.5 font-pixel text-[6px] text-[#F4C44E]">
                          {art.mediumCategory.toUpperCase()}
                        </span>
                      </div>

                      <div className="flex flex-1 flex-col p-3">
                        <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-[#F5EBD6] group-hover:text-[#F4C44E] sm:text-sm">
                          {art.title}
                        </h3>
                        <p className="mt-1 line-clamp-1 text-xs text-[#B8A88A]">
                          {art.artist}
                        </p>
                        <div className="mt-auto flex items-center justify-between gap-2 border-t border-[#4A1C26]/80 pt-2 text-[10px] text-[#B8A88A]">
                          <span className="truncate">{art.dateDisplay || "CC0"}</span>
                          <span className="shrink-0 text-[#F4C44E]">
                            {art.source.toUpperCase()}
                          </span>
                        </div>
                      </div>
                    </button>

                    {isFav && (
                      <span
                        title="Saved in Favorites"
                        className="absolute right-2.5 top-2.5 border border-[#F4C44E] bg-[#4A1C26]/95 px-1.5 py-0.5 font-pixel text-[8px] text-[#F4C44E]"
                      >
                        ★
                      </span>
                    )}
                  </article>
                );
              })}
            </div>

            {mode === "highlights" && visibleCount < displayedArt.length && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                  className="pixel-btn bg-[#2A141A] px-5 py-2.5 font-pixel text-[10px] text-[#F4C44E]"
                >
                  LOAD MORE ({displayedArt.length - visibleCount} REMAINING)
                </button>
              </div>
            )}

            {mode === "live" && (livePage > 1 || liveHasNext) && (
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={livePage <= 1 || liveLoading}
                  onClick={() =>
                    void runLiveSearch(query, selectedMedium, livePage - 1)
                  }
                  className="pixel-btn bg-[#2A141A] px-4 py-2 font-pixel text-[9px] text-[#F5EBD6] disabled:opacity-40"
                >
                  ← PREV
                </button>
                <span className="font-pixel text-[9px] text-[#B8A88A]">
                  PAGE {livePage}
                </span>
                <button
                  type="button"
                  disabled={!liveHasNext || liveLoading}
                  onClick={() =>
                    void runLiveSearch(query, selectedMedium, livePage + 1)
                  }
                  className="pixel-btn bg-[#2A141A] px-4 py-2 font-pixel text-[9px] text-[#F4C44E] disabled:opacity-40"
                >
                  NEXT →
                </button>
              </div>
            )}
          </>
        )}

        <ArtRevealOverlay
          artwork={revealArtwork}
          onComplete={handleArtRevealComplete}
        />

        <ArtworkDetailModal
          artwork={selectedArtwork}
          state={state}
          onClose={() => setSelectedArtwork(null)}
          onPatchState={onPatchState}
        />
      </div>
    );
  }

  // Expanded Gallery Search Console
  return (
    <div className="mx-auto w-full max-w-6xl">
      {renderModeTabs()}
      <section className="pixel-panel mx-auto w-full max-w-2xl border-[#9C7828] bg-[#1B080D]/92 p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-pixel text-[9px] text-[#F4C44E]">
              {mode === "live"
                ? "CLEVELAND MUSEUM + ART INSTITUTE OF CHICAGO · FINE ART ONLY"
                : loadingHighlights
                  ? "OPENING THE GALLERY DOORS..."
                  : `${highlights.length.toLocaleString()} CC0 FINE ART HIGHLIGHTS READY`}
            </p>
            <h1 className="mt-1.5 font-pixel text-xs text-[#F5EBD6] sm:text-sm">
              {mode === "live"
                ? "SEARCH MUSEUM VAULTS"
                : "EXPLORE THE GALLERY"}
            </h1>
          </div>
          <button
            type="button"
            onClick={onEditArtTastes}
            className="border border-[#4A1C26] bg-[#120609] px-2.5 py-1 text-xs text-[#B8A88A] hover:border-[#9C7828] hover:text-[#F4C44E]"
          >
            ✎ Art Tastes
          </button>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="mt-4 flex flex-col gap-2.5 sm:flex-row"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search artist, title, or style (e.g. Monet, Hokusai, Nocturne)..."
            className="flex-1 border-2 border-[#9C7828] bg-[#100508] px-3.5 py-2.5 text-sm text-[#F5EBD6] placeholder-[#B8A88A]/55 focus:border-[#F4C44E] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loadingHighlights}
            className="pixel-btn bg-[#9E2A2B] px-5 py-2.5 font-pixel text-[10px] text-[#F5EBD6]"
          >
            SEARCH ART
          </button>
        </form>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={highlights.length === 0}
            onClick={handleSurpriseMe}
            className="pixel-btn bg-[#5C1F2B] px-4 py-2 font-pixel text-[10px] text-[#F4C44E]"
          >
            ✨ SURPRISE ME
          </button>
          {mode === "highlights" && (
            <button
              type="button"
              disabled={highlights.length === 0}
              onClick={() => runHighlightsSearch("", "", "", "")}
              className="pixel-btn bg-[#2A141A] px-3.5 py-2 font-pixel text-[9px] text-[#F5EBD6]"
            >
              🖼️ BROWSE ALL HIGHLIGHTS
            </button>
          )}
        </div>

        {/* Fine Art Mediums */}
        <div className="mt-5 border-t border-[#4A1C26] pt-4">
          <p className="font-pixel text-[8px] text-[#B8A88A]">FINE ART MEDIUM</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {ART_MEDIUM_CATEGORIES.map((med) => {
              const active = selectedMedium === med;
              return (
                <button
                  key={med}
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    const next = active ? "" : med;
                    setSelectedMedium(next);
                  }}
                  className={`border px-2.5 py-1 text-xs transition-colors ${
                    active
                      ? "border-[#F4C44E] bg-[#5C1F2B] text-[#F4C44E]"
                      : "border-[#4A1C26] bg-[#120609] text-[#F5EBD6] hover:border-[#F4C44E]"
                  }`}
                >
                  {active ? `✓ ${med}` : med}
                </button>
              );
            })}
          </div>
        </div>

        {mode === "highlights" && (
          <>
            {/* Movements */}
            <div className="mt-4">
              <p className="font-pixel text-[8px] text-[#B8A88A]">MOVEMENTS</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ART_MOVEMENTS.map((mv) => {
                  const active = selectedMovement === mv;
                  return (
                    <button
                      key={mv}
                      type="button"
                      onClick={() => {
                        audioEngine.playClick();
                        setSelectedMovement(active ? "" : mv);
                      }}
                      className={`border px-2.5 py-1 text-xs transition-colors ${
                        active
                          ? "border-[#F4C44E] bg-[#5C1F2B] text-[#F4C44E]"
                          : "border-[#4A1C26] bg-[#120609] text-[#F4C44E] hover:border-[#F4C44E]"
                      }`}
                    >
                      {active ? `✓ ${mv}` : mv}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Subjects */}
            <div className="mt-4">
              <p className="font-pixel text-[8px] text-[#B8A88A]">SUBJECTS</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ART_SUBJECTS.map((subj) => {
                  const active = selectedSubject === subj;
                  return (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => {
                        audioEngine.playClick();
                        setSelectedSubject(active ? "" : subj);
                      }}
                      className={`border px-2.5 py-1 text-xs transition-colors ${
                        active
                          ? "border-[#F4C44E] bg-[#9E2A2B] text-[#F5EBD6]"
                          : "border-[#4A1C26] bg-[#120609] text-[#B8A88A] hover:border-[#F4C44E] hover:text-[#F5EBD6]"
                      }`}
                    >
                      {active ? `✓ ${subj}` : subj}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </section>

      <ArtRevealOverlay
        artwork={revealArtwork}
        onComplete={handleArtRevealComplete}
      />

      <ArtworkDetailModal
        artwork={selectedArtwork}
        state={state}
        onClose={() => setSelectedArtwork(null)}
        onPatchState={onPatchState}
      />
    </div>
  );
}
