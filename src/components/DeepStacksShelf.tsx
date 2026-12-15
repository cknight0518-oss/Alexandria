"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAudioPlayer } from "@/components/AudioPlayerProvider";
import { ProceduralBookCover } from "@/components/ProceduralBookCover";
import { audioEngine } from "@/lib/audio-engine";
import type { CatalogBook } from "@/types/catalog";
import type { DeliverResponse } from "@/types/deliver";
import type {
  GutenbergBook,
  GutenbergSearchResponse,
  LibriVoxAudiobook,
  LibriVoxSearchResponse,
} from "@/types/literature";
import type { LibraryState } from "@/types/state";

interface DeepStacksShelfProps {
  standardBooks: CatalogBook[];
  state: LibraryState;
  kindleConfigured: boolean;
  onStartSearchSequence: (resultCount: number) => void;
  onResetBookcase: () => void;
  onToggleTbr: (slug: string) => void;
  onOpenSettings: () => void;
  onStateUpdated: (nextState: LibraryState) => void;
  onSelectStandardBook: (book: CatalogBook) => void;
}

const QUICK_TOPICS = [
  "Fiction",
  "History",
  "Philosophy",
  "Poetry",
  "Adventure",
  "Mystery",
  "Science Fiction",
  "Drama",
];

function normalizeKey(title: string, author: string): string {
  const t = title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/^(the|a|an)\s+/, "")
    .trim();
  const aParts = author.toLowerCase().replace(/[^a-z\s]/g, "").trim().split(/\s+/);
  const last = aParts[aParts.length - 1] ?? "";
  return `${t}|${last}`;
}

export function DeepStacksShelf({
  standardBooks,
  state,
  kindleConfigured,
  onStartSearchSequence,
  onResetBookcase,
  onToggleTbr,
  onOpenSettings,
  onStateUpdated,
  onSelectStandardBook,
}: DeepStacksShelfProps) {
  const { playTrack, currentTrack, isPlaying } = useAudioPlayer();

  const [query, setQuery] = useState("");
  const [activeTopic, setActiveTopic] = useState("");
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<GutenbergSearchResponse | null>(null);
  const [recessing, setRecessing] = useState(false);
  const [cardsRevealed, setCardsRevealed] = useState(false);
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [selectedBook, setSelectedBook] = useState<GutenbergBook | null>(null);
  const [delivering, setDelivering] = useState<"kindle" | "drive" | "both" | null>(
    null
  );
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
    needsSettings?: boolean;
  } | null>(null);
  const [matchedAudio, setMatchedAudio] = useState<LibriVoxAudiobook | null>(null);
  const [checkingAudio, setCheckingAudio] = useState(false);
  const searchAbortRef = useRef<AbortController | null>(null);

  const standardLookup = useMemo(() => {
    const map = new Map<string, CatalogBook>();
    for (const b of standardBooks) {
      map.set(normalizeKey(b.title, b.author), b);
    }
    return map;
  }, [standardBooks]);

  const tbrSet = useMemo(() => new Set(state.tbr), [state.tbr]);

  const fetchGutenberg = useCallback(
    async (
      searchQuery: string,
      topic: string,
      pageNum: number,
      triggerChoreography = true
    ) => {
      if (searchAbortRef.current) {
        searchAbortRef.current.abort();
      }
      if (revealTimerRef.current) {
        clearTimeout(revealTimerRef.current);
        revealTimerRef.current = null;
      }

      const controller = new AbortController();
      searchAbortRef.current = controller;

      const labelParts: string[] = [];
      if (searchQuery.trim()) labelParts.push(searchQuery.trim());
      if (topic) labelParts.push(topic);
      setActiveLabel(labelParts.length > 0 ? labelParts.join(" · ") : "Popular Deep Stacks");

      if (triggerChoreography) {
        audioEngine.playWhoosh();
        setRecessing(false);
        setCardsRevealed(false);
        onStartSearchSequence(24);
      }

      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (searchQuery.trim()) params.set("q", searchQuery.trim());
        if (topic) params.set("topic", topic);
        params.set("page", String(pageNum));

        const res = await fetch(
          `/api/v2/literature/gutenberg?${params.toString()}`,
          { credentials: "same-origin", signal: controller.signal }
        );
        const body = (await res.json().catch(() => null)) as
          | GutenbergSearchResponse
          | { error?: { message?: string } }
          | null;

        if (!res.ok) {
          throw new Error(
            (body && "error" in body ? body.error?.message : undefined) ??
              "Failed to search Project Gutenberg."
          );
        }
        const parsed = body as GutenbergSearchResponse;
        setData(parsed);

        if (triggerChoreography) {
          onStartSearchSequence(parsed.books.length);
          const prefersReduced =
            typeof window !== "undefined" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          if (prefersReduced) {
            setCardsRevealed(true);
          } else {
            revealTimerRef.current = setTimeout(() => {
              setCardsRevealed(true);
            }, 950);
          }
        } else {
          setCardsRevealed(true);
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : "Could not reach Project Gutenberg."
        );
        setCardsRevealed(true);
      } finally {
        if (searchAbortRef.current === controller) {
          setLoading(false);
        }
      }
    },
    [onStartSearchSequence]
  );

  useEffect(() => {
    return () => {
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
      if (searchAbortRef.current) searchAbortRef.current.abort();
    };
  }, []);

  // Cached on-demand LibriVox match check when opening a Deep Stacks book modal
  useEffect(() => {
    let active = true;

    queueMicrotask(() => {
      if (!active) return;
      if (!selectedBook) {
        setMatchedAudio(null);
        setCheckingAudio(false);
        return;
      }
      setCheckingAudio(true);
      setMatchedAudio(null);

      const shortTitle = selectedBook.title.split(":")[0].split(";")[0].trim();
      fetch(
        `/api/v2/literature/librivox?q=${encodeURIComponent(shortTitle)}&limit=5`,
        { credentials: "same-origin" }
      )
        .then((res) => (res.ok ? res.json() : null))
        .then((resData: LibriVoxSearchResponse | null) => {
          if (!active || !resData?.audiobooks?.length) return;
          const targetKey = normalizeKey(selectedBook.title, selectedBook.author);
          const exact = resData.audiobooks.find(
            (ab) => normalizeKey(ab.title, ab.author) === targetKey
          );
          if (exact) setMatchedAudio(exact);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setCheckingAudio(false);
        });
    });

    return () => {
      active = false;
    };
  }, [selectedBook]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    void fetchGutenberg(query, activeTopic, 1, true);
  };

  const handleTopicClick = (topic: string) => {
    const nextTopic = activeTopic === topic ? "" : topic;
    setActiveTopic(nextTopic);
    setPage(1);
    void fetchGutenberg(query, nextTopic, 1, true);
  };

  const handleSearchAgain = () => {
    if (revealTimerRef.current) {
      clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    audioEngine.playClick();
    setRecessing(true);
    setTimeout(() => {
      setActiveLabel(null);
      setData(null);
      setError(null);
      setCardsRevealed(false);
      setRecessing(false);
      onResetBookcase();
    }, 200);
  };

  const handleDeliver = async (mode: "kindle" | "drive" | "both") => {
    if (!selectedBook) return;
    setStatusMessage(null);
    const sendToKindle = mode === "kindle" || mode === "both";
    const saveToDrive = mode === "drive" || mode === "both";

    if (sendToKindle && !kindleConfigured) {
      setStatusMessage({
        type: "error",
        text: "Configure your @kindle.com address first, or use Save to Drive.",
        needsSettings: true,
      });
      return;
    }

    setDelivering(mode);
    audioEngine.playClick();

    try {
      const res = await fetch("/api/v1/deliver", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          books: [
            {
              slug: selectedBook.slug,
              title: selectedBook.title,
              author: selectedBook.author,
              epubUrl: selectedBook.epubUrl,
              ...(selectedBook.epubNoImagesUrl
                ? { fallbackEpubUrl: selectedBook.epubNoImagesUrl }
                : {}),
            },
          ],
          sendToKindle,
          saveToDrive,
        }),
      });

      const body = (await res.json().catch(() => null)) as
        | DeliverResponse
        | { error?: { code?: string; message?: string } }
        | null;

      if (!res.ok) {
        const errCode = body && "error" in body ? body.error?.code : undefined;
        const errMsg =
          (body && "error" in body ? body.error?.message : undefined) ??
          "Delivery failed.";
        setStatusMessage({
          type: "error",
          text: errMsg,
          needsSettings: errCode === "KINDLE_EMAIL_MISSING",
        });
        return;
      }

      if (body && "state" in body) {
        onStateUpdated(body.state);
      }

      audioEngine.playSuccess();
      setStatusMessage({
        type: "success",
        text:
          mode === "both"
            ? "Delivered to Kindle and saved to Google Drive!"
            : mode === "drive"
              ? "Saved to Google Drive!"
              : "Delivered to your Kindle!",
      });
    } catch {
      setStatusMessage({
        type: "error",
        text: "Network error while delivering book. Please try again.",
      });
    } finally {
      setDelivering(null);
    }
  };

  const folderLabel =
    state.wingFolders?.books?.isCustom && state.wingFolders.books.name
      ? state.wingFolders.books.name
      : `${state.driveFolderName || "Alexandria"}/Books/Ebooks`;

  // Expanded Deep Stacks Vault Search Console (mirrors Curated Collection)
  if (!activeLabel) {
    return (
      <section className="pixel-panel mx-auto w-full max-w-2xl border-[#3F6B80] bg-[#0B121B]/92 p-5 sm:p-7">
        <p className="font-pixel text-[9px] text-[#67D4E8]">
          SUBTERRANEAN VAULTS · 70,000+ PROJECT GUTENBERG VOLUMES
        </p>
        <h2 className="mt-1.5 font-pixel text-xs text-[#F5EBD6] sm:text-sm">
          SEARCH THE DEEP STACKS
        </h2>
        <p className="mt-1.5 text-xs text-[#9BB6C4]">
          Every volume down here is bound in a dusty antique cover and ready for Kindle or Drive.
        </p>

        <form
          onSubmit={handleSearchSubmit}
          className="mt-4 flex flex-col gap-2.5 sm:flex-row"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title, author, or subject (e.g. Hemingway, Verne, Poe)..."
            className="flex-1 border-2 border-[#3F6B80] bg-[#070B12] px-3.5 py-2.5 text-sm text-[#F5EBD6] placeholder-[#9BB6C4]/55 focus:border-[#67D4E8] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="pixel-btn border-[#67D4E8] bg-[#163647] px-5 py-2.5 font-pixel text-[10px] text-[#DCF8FF]"
          >
            SEARCH VAULTS
          </button>
        </form>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setActiveTopic("");
              setPage(1);
              void fetchGutenberg("", "", 1, true);
            }}
            className="pixel-btn border-[#3F6B80] bg-[#122433] px-4 py-2 font-pixel text-[9px] text-[#67D4E8]"
          >
            🏛️ BROWSE POPULAR STACKS
          </button>
        </div>

        <div className="mt-5 border-t border-[#1C2A3A] pt-4">
          <p className="font-pixel text-[8px] text-[#9BB6C4]">VAULT TOPICS</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {QUICK_TOPICS.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => handleTopicClick(topic)}
                className="border border-[#2A4254] bg-[#0E1924] px-2.5 py-1 text-xs text-[#DCF8FF] transition-colors hover:border-[#67D4E8] hover:text-[#67D4E8]"
              >
                {topic}
              </button>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      {/* Slim Collapsed Vault Pill Bar */}
      <div className="pixel-panel flex flex-wrap items-center justify-between gap-3 border-[#3F6B80] bg-[#0B121B]/92 px-4 py-2.5">
        <p className="text-xs text-[#F5EBD6] sm:text-sm">
          {loading ? (
            <span className="text-[#67D4E8]">Searching the Deep Stacks…</span>
          ) : (
            <>
              Showing{" "}
              <strong className="text-[#67D4E8]">
                {(data?.books.length ?? 0).toLocaleString()}
              </strong>{" "}
              vault {data?.books.length === 1 ? "volume" : "volumes"} for{" "}
              <span className="text-[#67D4E8]">&lsquo;{activeLabel}&rsquo;</span>{" "}
              (Page {page})
            </>
          )}
        </p>

        <button
          type="button"
          onClick={handleSearchAgain}
          className="pixel-btn border-[#3F6B80] bg-[#122433] px-3 py-1.5 font-pixel text-[9px] text-[#DCF8FF]"
        >
          🔍 SEARCH AGAIN
        </button>
      </div>

      {/* Error / Illuminating / Results Grid */}
      {error ? (
        <div className="pixel-panel mx-auto max-w-md border-[#3F6B80] bg-[#0B121B]/92 p-6 text-center">
          <p className="font-pixel text-[10px] text-[#67D4E8]">
            DEEP STACKS TEMPORARILY UNAVAILABLE
          </p>
          <p className="mt-2 text-xs text-[#9BB6C4]">{error}</p>
          <button
            type="button"
            onClick={() => void fetchGutenberg(query, activeTopic, page, true)}
            className="pixel-btn mt-4 border-[#3F6B80] bg-[#122433] px-4 py-2 font-pixel text-[9px] text-[#DCF8FF]"
          >
            RETRY
          </button>
        </div>
      ) : !cardsRevealed || (loading && !data) ? (
        <div className="flex min-h-[220px] items-center justify-center">
          <p className="border border-[#67D4E8]/80 bg-[#0B121B]/88 px-4 py-2 font-pixel text-[9px] tracking-wider text-[#67D4E8]">
            ILLUMINATING THE DEEP VAULTS...
          </p>
        </div>
      ) : data && data.books.length === 0 ? (
        <div className="pixel-panel mx-auto max-w-md border-[#3F6B80] bg-[#0B121B]/92 p-6 text-center">
          <p className="font-pixel text-[10px] text-[#67D4E8]">NO VOLUMES FOUND</p>
          <p className="mt-2 text-xs text-[#9BB6C4]">
            Try a different author, keyword, or topic.
          </p>
          <button
            type="button"
            onClick={handleSearchAgain}
            className="pixel-btn mt-4 border-[#3F6B80] bg-[#122433] px-4 py-2 font-pixel text-[9px] text-[#DCF8FF]"
          >
            SEARCH AGAIN
          </button>
        </div>
      ) : (
        data && (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {data.books.map((book, idx) => {
                const curatedMatch = standardLookup.get(
                  normalizeKey(book.title, book.author)
                );
                const inTbr = tbrSet.has(book.slug);
                const sentRecord = state.sent[book.slug];
                const staggerMs = Math.min(idx, 18) * 32;

                return (
                  <article
                    key={book.slug}
                    className={`pixel-panel group relative flex flex-col overflow-hidden border-[#3F6B80]/90 bg-[#0B121B]/92 transition-all duration-200 hover:-translate-y-1 hover:border-[#67D4E8] ${
                      recessing
                        ? "translate-y-4 scale-95 opacity-0"
                        : "animate-shelf-emerge"
                    }`}
                    style={{
                      animationDelay: recessing ? "0ms" : `${staggerMs}ms`,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playClick();
                        setStatusMessage(null);
                        setSelectedBook(book);
                      }}
                      className="flex flex-1 flex-col text-left focus:outline-none"
                    >
                      <div className="relative aspect-[2/3] w-full overflow-hidden border-b-2 border-[#472E1E] bg-[#1C120B]">
                        <ProceduralBookCover
                          seed={book.slug}
                          title={book.title}
                          author={book.author}
                          subjects={book.subjects}
                        />
                        {sentRecord && (
                          <span className="absolute left-2 top-2 border border-[#F4C44E] bg-[#18110D]/90 px-1.5 py-0.5 font-pixel text-[7px] text-[#F4C44E]">
                            SENT
                          </span>
                        )}
                        {curatedMatch && (
                          <span className="absolute bottom-2 left-2 border border-[#74C69D] bg-[#18110D]/92 px-1.5 py-0.5 font-pixel text-[6px] text-[#74C69D]">
                            ★ CURATED ED.
                          </span>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col p-3">
                        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-[#F5EBD6] group-hover:text-[#F4C44E]">
                          {book.title}
                        </h3>
                        <p className="mt-1 line-clamp-1 text-xs text-[#B8A88A]">
                          {book.author}
                        </p>
                        <div className="mt-auto pt-2.5 text-[11px] text-[#B8A88A]">
                          <div className="flex items-center justify-between border-t border-[#472E1E]/80 pt-2">
                            <span>PG #{book.gutenbergId}</span>
                            <span className="text-[#F4C44E]">
                              {book.downloadCount > 0
                                ? `${book.downloadCount.toLocaleString()} ↓`
                                : "EPUB"}
                            </span>
                          </div>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleTbr(book.slug);
                      }}
                      aria-label={inTbr ? "Remove from TBR" : "Save to TBR"}
                      className={`absolute right-2 top-2 border px-2 py-1 font-pixel text-[9px] ${
                        inTbr
                          ? "border-[#F4C44E] bg-[#472E1E]/95 text-[#F4C44E]"
                          : "border-[#9C7828]/80 bg-[#18110D]/85 text-[#B8A88A] hover:border-[#F4C44E] hover:text-[#F4C44E]"
                      }`}
                    >
                      {inTbr ? "★" : "☆"}
                    </button>
                  </article>
                );
              })}
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={!data.hasPrev || loading}
                onClick={() => {
                  const prev = Math.max(1, page - 1);
                  setPage(prev);
                  void fetchGutenberg(query, activeTopic, prev);
                }}
                className="pixel-btn bg-[#2A1B12] px-4 py-2 font-pixel text-[9px] text-[#F5EBD6] disabled:opacity-40"
              >
                ← PREV
              </button>
              <span className="font-pixel text-[9px] text-[#B8A88A]">
                PAGE {page}
              </span>
              <button
                type="button"
                disabled={!data.hasNext || loading}
                onClick={() => {
                  const next = page + 1;
                  setPage(next);
                  void fetchGutenberg(query, activeTopic, next);
                }}
                className="pixel-btn bg-[#2A1B12] px-4 py-2 font-pixel text-[9px] text-[#F4C44E] disabled:opacity-40"
              >
                NEXT →
              </button>
            </div>
          </>
        )
      )}

      {/* Deep Stacks Book Detail Modal */}
      {selectedBook && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={selectedBook.title}
          onClick={() => setSelectedBook(null)}
        >
          <div
            className="pixel-panel relative max-h-[90vh] w-full max-w-2xl overflow-y-auto p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedBook(null)}
              className="pixel-btn absolute right-4 top-4 bg-[#2A1B12] px-2.5 py-1 font-pixel text-[9px] text-[#B8A88A] hover:text-[#F5EBD6]"
            >
              ESC
            </button>

            <div className="flex flex-col gap-5 sm:flex-row">
              <div className="mx-auto aspect-[2/3] w-40 shrink-0 overflow-hidden border-2 border-[#9C7828] sm:mx-0 sm:w-44">
                <ProceduralBookCover
                  seed={selectedBook.slug}
                  title={selectedBook.title}
                  author={selectedBook.author}
                  subjects={selectedBook.subjects}
                />
              </div>

              <div className="flex flex-1 flex-col pr-0 sm:pr-12">
                <span className="w-fit border border-[#9C7828] bg-[#2A1B12] px-2 py-0.5 font-pixel text-[7px] text-[#F4C44E]">
                  DEEP STACKS · GUTENBERG #{selectedBook.gutenbergId}
                </span>
                <h2 className="mt-2 font-pixel text-xs leading-relaxed text-[#F4C44E] sm:text-sm">
                  {selectedBook.title}
                </h2>
                <p className="mt-1.5 text-sm text-[#F5EBD6]">
                  {selectedBook.author}
                </p>

                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <span className="border border-[#472E1E] bg-[#120D0A] px-2 py-1 text-[#B8A88A]">
                    {selectedBook.downloadCount.toLocaleString()} downloads
                  </span>
                  <span className="border border-[#472E1E] bg-[#120D0A] px-2 py-1 uppercase text-[#F4C44E]">
                    {selectedBook.languages.join(", ")}
                  </span>
                </div>

                {selectedBook.subjects.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {selectedBook.subjects.slice(0, 5).map((subj) => (
                      <span
                        key={subj}
                        className="border border-[#472E1E] bg-[#1C120B] px-2 py-0.5 text-[11px] text-[#B8A88A]"
                      >
                        {subj}
                      </span>
                    ))}
                  </div>
                )}

                {/* Curated Standard Ebooks upgrade banner */}
                {(() => {
                  const curated = standardLookup.get(
                    normalizeKey(selectedBook.title, selectedBook.author)
                  );
                  if (!curated) return null;
                  return (
                    <div className="mt-3 border border-[#74C69D]/70 bg-[#163628]/70 p-2.5 text-xs text-[#B7E4C7]">
                      <p>
                        A finely typeset <strong>Standard Ebooks</strong> edition
                        exists for this title!
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBook(null);
                          onSelectStandardBook(curated);
                        }}
                        className="mt-1.5 font-pixel text-[8px] text-[#F4C44E] underline underline-offset-4"
                      >
                        OPEN CURATED EDITION →
                      </button>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* On-demand LibriVox match */}
            {checkingAudio ? (
              <p className="mt-4 text-[11px] text-[#B8A88A]">
                Checking LibriVox for matching audiobook…
              </p>
            ) : (
              matchedAudio && (
                <div className="mt-4 border border-[#F4C44E]/75 bg-[#2A1B12]/70 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-pixel text-[8px] text-[#F4C44E]">
                        🎧 MATCHING LIBRIVOX AUDIOBOOK
                      </p>
                      <p className="mt-1 text-xs text-[#B8A88A]">
                        {matchedAudio.title}
                        {matchedAudio.totalTime ? ` · ${matchedAudio.totalTime}` : ""}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {matchedAudio.previewStreamUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            playTrack({
                              id: matchedAudio.slug,
                              title: matchedAudio.title,
                              subtitle: `${matchedAudio.author} · Ch. 1 Preview`,
                              src: matchedAudio.previewStreamUrl!,
                              kind: "audiobook",
                            })
                          }
                          className="pixel-btn bg-[#472E1E] px-3 py-1.5 font-pixel text-[8px] text-[#F4C44E]"
                        >
                          {currentTrack?.id === matchedAudio.slug && isPlaying
                            ? "❚❚ PAUSE"
                            : "▶ PREVIEW"}
                        </button>
                      )}
                      {matchedAudio.zipUrl && (
                        <a
                          href={matchedAudio.zipUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="pixel-btn bg-[#2D6A4F] px-3 py-1.5 font-pixel text-[8px] text-[#F5EBD6]"
                        >
                          ⬇ ZIP
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              )
            )}

            {statusMessage && (
              <div
                className={`mt-4 border px-3 py-2.5 text-xs ${
                  statusMessage.type === "success"
                    ? "border-[#2D6A4F] bg-[#163628]/90 text-[#B7E4C7]"
                    : "border-[#9E2A2B] bg-[#3B1212]/90 text-[#F5EBD6]"
                }`}
              >
                <p>{statusMessage.text}</p>
                {statusMessage.needsSettings && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="mt-2 text-[#F4C44E] underline underline-offset-4"
                  >
                    Open Kindle / Drive Settings →
                  </button>
                )}
              </div>
            )}

            <div className="mt-5 border-t border-[#472E1E] pt-4">
              <div className="mb-3 flex items-center justify-between text-xs text-[#B8A88A]">
                <span>
                  Drive folder: <code className="text-[#74C69D]">/{folderLabel}</code>
                </span>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="text-[#F4C44E] underline underline-offset-4"
                >
                  Change folder
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <button
                  type="button"
                  disabled={delivering !== null}
                  onClick={() => void handleDeliver("drive")}
                  className="pixel-btn bg-[#2D6A4F] px-3 py-3 font-pixel text-[10px] text-[#F5EBD6]"
                >
                  {delivering === "drive" ? "SAVING..." : "SAVE TO DRIVE"}
                </button>
                <button
                  type="button"
                  disabled={delivering !== null}
                  onClick={() => void handleDeliver("kindle")}
                  className="pixel-btn bg-[#9E2A2B] px-3 py-3 font-pixel text-[10px] text-[#F5EBD6]"
                >
                  {delivering === "kindle" ? "SENDING..." : "SEND TO KINDLE"}
                </button>
                <button
                  type="button"
                  disabled={delivering !== null}
                  onClick={() => void handleDeliver("both")}
                  className="pixel-btn bg-[#5A3E1B] px-3 py-3 font-pixel text-[10px] text-[#F5EBD6]"
                >
                  {delivering === "both" ? "SENDING..." : "KINDLE + DRIVE"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
