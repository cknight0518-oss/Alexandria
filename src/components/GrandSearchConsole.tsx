"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArtworkDetailModal } from "@/components/ArtworkDetailModal";
import { useAudioPlayer } from "@/components/AudioPlayerProvider";
import { ProceduralBookCover } from "@/components/ProceduralBookCover";
import { audioEngine } from "@/lib/audio-engine";
import { getCoverProxyUrl } from "@/lib/catalog-utils";
import type {
  ArtHighlightsCatalog,
  ArtSearchResponse,
  ArtworkItem,
} from "@/types/art";
import type { CatalogBook } from "@/types/catalog";
import type {
  GutenbergBook,
  GutenbergSearchResponse,
} from "@/types/literature";
import type {
  MusicRecording,
  MusicRecordingsResponse,
  MutopiaCatalog,
  MutopiaScore,
} from "@/types/music";
import type { LibraryState, PatchStateInput } from "@/types/state";

interface GrandSearchConsoleProps {
  initialQuery: string;
  books: CatalogBook[];
  state: LibraryState;
  onPatchState: (patch: PatchStateInput) => Promise<LibraryState>;
  onSelectBook: (book: CatalogBook) => void;
  onOpenWing: (wing: "literature" | "art" | "music") => void;
}

const GRAND_SUGGESTIONS = [
  "Nocturne",
  "Shakespeare",
  "Impressionism",
  "Beethoven",
  "Moonlight",
  "Venice",
  "Chopin",
  "Mythology",
];

export function GrandSearchConsole({
  initialQuery,
  books,
  state,
  onPatchState,
  onSelectBook,
  onOpenWing,
}: GrandSearchConsoleProps) {
  const { playTrack, currentTrack, isPlaying } = useAudioPlayer();

  const [input, setInput] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);

  const [artCatalog, setArtCatalog] = useState<ArtworkItem[]>([]);
  const [scoreCatalog, setScoreCatalog] = useState<MutopiaScore[]>([]);
  const [loadingIndexes, setLoadingIndexes] = useState(true);

  const [deepLoading, setDeepLoading] = useState(false);
  const [deepLoadedFor, setDeepLoadedFor] = useState<string | null>(null);
  const [deepBooks, setDeepBooks] = useState<GutenbergBook[]>([]);
  const [deepArt, setDeepArt] = useState<ArtworkItem[]>([]);
  const [deepAudio, setDeepAudio] = useState<MusicRecording[]>([]);

  const [selectedArtwork, setSelectedArtwork] = useState<ArtworkItem | null>(
    null
  );

  // Sync if launched with a new query from Lobby
  const [prevInitialQuery, setPrevInitialQuery] = useState(initialQuery);
  if (initialQuery !== prevInitialQuery) {
    setPrevInitialQuery(initialQuery);
    if (initialQuery) {
      setInput(initialQuery);
      setActiveQuery(initialQuery);
    }
  }

  // Lazy-load Art & Mutopia static indexes in parallel once Grand Search opens
  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/data/art-highlights.json", { cache: "default" })
        .then((r) => (r.ok ? (r.json() as Promise<ArtHighlightsCatalog>) : null))
        .catch(() => null),
      fetch("/data/mutopia-catalog.json", { cache: "default" })
        .then((r) => (r.ok ? (r.json() as Promise<MutopiaCatalog>) : null))
        .catch(() => null),
    ]).then(([artData, mutopiaData]) => {
      if (!active) return;
      if (artData?.artworks) setArtCatalog(artData.artworks);
      if (mutopiaData?.scores) setScoreCatalog(mutopiaData.scores);
      setLoadingIndexes(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const needle = activeQuery.trim().toLowerCase();

  const matchedBooks = useMemo(() => {
    if (!needle) return [];
    return books
      .filter((b) =>
        `${b.title} ${b.author} ${b.subjects.join(" ")} ${b.moods.join(" ")}`
          .toLowerCase()
          .includes(needle)
      )
      .slice(0, 8);
  }, [books, needle]);

  const matchedArt = useMemo(() => {
    if (!needle) return [];
    return artCatalog
      .filter((a) =>
        `${a.title} ${a.artist} ${a.mediumCategory} ${a.movement ?? ""} ${a.subjects.join(" ")}`
          .toLowerCase()
          .includes(needle)
      )
      .slice(0, 8);
  }, [artCatalog, needle]);

  const matchedScores = useMemo(() => {
    if (!needle) return [];
    return scoreCatalog
      .filter((s) =>
        `${s.title} ${s.composer} ${s.opus ?? ""} ${s.style} ${s.instrument}`
          .toLowerCase()
          .includes(needle)
      )
      .slice(0, 8);
  }, [scoreCatalog, needle]);

  const runDeepFanOut = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    audioEngine.playWhoosh();
    setDeepLoading(true);
    setDeepLoadedFor(trimmed);

    const fetchWithBudget = async <T,>(url: string): Promise<T | null> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5_500);
      try {
        const res = await fetch(url, {
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (!res.ok) return null;
        return (await res.json()) as T;
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    };

    const [gutenbergRes, artRes, musicRes] = await Promise.all([
      fetchWithBudget<GutenbergSearchResponse>(
        `/api/v2/literature/gutenberg?q=${encodeURIComponent(trimmed)}&page=1`
      ),
      fetchWithBudget<ArtSearchResponse>(
        `/api/v2/art/search?q=${encodeURIComponent(trimmed)}&page=1`
      ),
      fetchWithBudget<MusicRecordingsResponse>(
        `/api/v2/music/recordings?q=${encodeURIComponent(trimmed)}&limit=8`
      ),
    ]);

    setDeepBooks((gutenbergRes?.books ?? []).slice(0, 6));
    setDeepArt((artRes?.artworks ?? []).slice(0, 6));
    setDeepAudio((musicRes?.recordings ?? []).slice(0, 6));
    setDeepLoading(false);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    audioEngine.playClick();
    setActiveQuery(trimmed);
    setDeepLoadedFor(null);
    setDeepBooks([]);
    setDeepArt([]);
    setDeepAudio([]);
  };

  const totalCurated =
    matchedBooks.length + matchedArt.length + matchedScores.length;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      {/* Grand Search Bar */}
      <section className="pixel-panel mx-auto max-w-3xl bg-[#18110D]/92 p-5">
        <p className="font-pixel text-[9px] text-[#F4C44E]">
          ✦ GRAND SEARCH · BOOKS + FINE ART + MUSIC
        </p>
        <form
          onSubmit={handleSubmit}
          className="mt-3 flex flex-col gap-2.5 sm:flex-row"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Search across all 3 wings (e.g. Nocturne, Shakespeare, Impressionism)..."
            className="flex-1 border-2 border-[#9C7828] bg-[#100B09] px-3.5 py-2.5 text-sm text-[#F5EBD6] placeholder-[#B8A88A]/55 focus:border-[#F4C44E] focus:outline-none"
          />
          <button
            type="submit"
            className="pixel-btn bg-[#9C7828] px-5 py-2.5 font-pixel text-[10px] text-[#120D0A]"
          >
            SEARCH ALL
          </button>
        </form>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {GRAND_SUGGESTIONS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => {
                audioEngine.playClick();
                setInput(chip);
                setActiveQuery(chip);
                setDeepLoadedFor(null);
              }}
              className="border border-[#472E1E] bg-[#1C120B] px-2.5 py-1 text-xs text-[#F5EBD6] hover:border-[#F4C44E] hover:text-[#F4C44E]"
            >
              {chip}
            </button>
          ))}
        </div>
      </section>

      {!needle ? (
        <div className="pixel-panel mx-auto max-w-md bg-[#18110D]/90 p-6 text-center">
          <p className="font-pixel text-[10px] text-[#F4C44E]">
            ENTER A THEME, ARTIST, AUTHOR, OR COMPOSER
          </p>
          <p className="mt-2 text-xs text-[#B8A88A]">
            Instantly searches Standard Ebooks, 1,844 Fine Art Highlights, and
            1,948 Mutopia Scores—plus live Deep Archives on demand.
          </p>
        </div>
      ) : loadingIndexes ? (
        <div className="flex min-h-[160px] items-center justify-center">
          <p className="border border-[#9C7828] bg-[#18110D]/90 px-4 py-2 font-pixel text-[9px] text-[#F4C44E]">
            CONSULTING ALL THREE WINGS...
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Summary + Live Deep Archives trigger */}
          <div className="pixel-panel flex flex-wrap items-center justify-between gap-3 bg-[#18110D]/92 px-4 py-3">
            <p className="text-xs text-[#F5EBD6] sm:text-sm">
              Found <strong className="text-[#F4C44E]">{totalCurated}</strong>{" "}
              curated matches for{" "}
              <span className="text-[#F4C44E]">&lsquo;{activeQuery}&rsquo;</span>{" "}
              across all 3 wings
            </p>
            <button
              type="button"
              disabled={deepLoading}
              onClick={() => void runDeepFanOut(activeQuery)}
              className="pixel-btn bg-[#2D6A4F] px-3.5 py-2 font-pixel text-[8px] text-[#F5EBD6]"
            >
              {deepLoading
                ? "SEARCHING LIVE ARCHIVES..."
                : deepLoadedFor === activeQuery
                  ? "✓ DEEP ARCHIVES LOADED"
                  : "🔎 SEARCH DEEP ARCHIVES (LIVE)"}
            </button>
          </div>

          {/* 1. Literature Shelf */}
          <section className="pixel-panel bg-[#18110D]/90 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-pixel text-[10px] text-[#F4C44E]">
                📖 LITERATURE ({matchedBooks.length + deepBooks.length})
              </h2>
              <button
                type="button"
                onClick={() => onOpenWing("literature")}
                className="text-xs text-[#F4C44E] underline underline-offset-4 hover:text-[#F5EBD6]"
              >
                Open Reading Room →
              </button>
            </div>

            {matchedBooks.length === 0 && deepBooks.length === 0 ? (
              <p className="mt-3 text-xs text-[#B8A88A]">
                No curated book matches—try &ldquo;Search Deep Archives&rdquo; to
                query 70,000+ Gutenberg books.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                {matchedBooks.map((book) => (
                  <button
                    key={book.slug}
                    type="button"
                    onClick={() => onSelectBook(book)}
                    className="group border border-[#472E1E] bg-[#120D0A] p-2 text-left hover:border-[#F4C44E]"
                  >
                    <div className="relative aspect-[2/3] w-full overflow-hidden border border-[#472E1E]">
                      <Image
                        src={getCoverProxyUrl(book.coverUrl)}
                        alt={book.title}
                        fill
                        unoptimized
                        sizes="140px"
                        className="object-cover"
                      />
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs font-semibold text-[#F5EBD6] group-hover:text-[#F4C44E]">
                      {book.title}
                    </p>
                    <p className="line-clamp-1 text-[11px] text-[#B8A88A]">
                      {book.author}
                    </p>
                  </button>
                ))}

                {deepBooks.map((gb) => (
                  <button
                    key={gb.slug}
                    type="button"
                    onClick={() => onOpenWing("literature")}
                    className="group border border-[#3F6B80]/80 bg-[#0B121B] p-2 text-left hover:border-[#67D4E8]"
                  >
                    <div className="aspect-[2/3] w-full overflow-hidden">
                      <ProceduralBookCover
                        seed={gb.slug}
                        title={gb.title}
                        author={gb.author}
                      />
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs font-semibold text-[#DCF8FF]">
                      {gb.title}
                    </p>
                    <p className="line-clamp-1 text-[11px] text-[#9BB6C4]">
                      Deep Stacks · {gb.author}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* 2. Fine Art Shelf */}
          <section className="pixel-panel border-[#9C7828]/80 bg-[#1B080D]/90 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-pixel text-[10px] text-[#F4C44E]">
                🖼️ FINE ART ({matchedArt.length + deepArt.length})
              </h2>
              <button
                type="button"
                onClick={() => onOpenWing("art")}
                className="text-xs text-[#F4C44E] underline underline-offset-4 hover:text-[#F5EBD6]"
              >
                Open The Gallery →
              </button>
            </div>

            {matchedArt.length === 0 && deepArt.length === 0 ? (
              <p className="mt-3 text-xs text-[#B8A88A]">
                No curated art matches—try &ldquo;Search Deep Archives&rdquo; to
                query Cleveland &amp; AIC live.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[...matchedArt, ...deepArt].slice(0, 8).map((art) => (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => setSelectedArtwork(art)}
                    className="group border border-[#4A1C26] bg-[#120609] p-2 text-left hover:border-[#F4C44E]"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden border border-[#4A1C26] bg-[#090305]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={art.thumbUrl}
                        alt={art.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs font-semibold text-[#F5EBD6] group-hover:text-[#F4C44E]">
                      {art.title}
                    </p>
                    <p className="line-clamp-1 text-[11px] text-[#B8A88A]">
                      {art.artist}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* 3. Music & Sheet Music Shelf */}
          <section className="pixel-panel border-[#9C7828]/80 bg-[#121B14]/90 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-pixel text-[10px] text-[#F4C44E]">
                🎼 CONSERVATORY ({matchedScores.length + deepAudio.length})
              </h2>
              <button
                type="button"
                onClick={() => onOpenWing("music")}
                className="text-xs text-[#F4C44E] underline underline-offset-4 hover:text-[#F5EBD6]"
              >
                Open Conservatory →
              </button>
            </div>

            {matchedScores.length === 0 && deepAudio.length === 0 ? (
              <p className="mt-3 text-xs text-[#B8A88A]">
                No Mutopia score matches—try &ldquo;Search Deep Archives&rdquo;
                for live public-domain recordings.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {deepAudio.map((rec) => {
                  const playing = currentTrack?.id === rec.id && isPlaying;
                  return (
                    <div
                      key={rec.id}
                      className="flex flex-col justify-between border border-[#2D4032] bg-[#0D140F] p-3"
                    >
                      <div>
                        <span className="font-pixel text-[7px] text-[#F4C44E]">
                          ♪ {rec.collection.toUpperCase()}
                        </span>
                        <p className="mt-1 line-clamp-1 text-xs font-semibold text-[#F5EBD6]">
                          {rec.title}
                        </p>
                        <p className="line-clamp-1 text-[11px] text-[#B8A88A]">
                          {rec.composer}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          playTrack({
                            id: rec.id,
                            title: rec.title,
                            subtitle: rec.composer,
                            src: rec.streamUrl,
                            kind: "music",
                          })
                        }
                        className="pixel-btn mt-2.5 w-fit bg-[#2D6A4F] px-3 py-1 font-pixel text-[8px] text-[#F5EBD6]"
                      >
                        {playing ? "❚❚ PAUSE" : "▶ PLAY"}
                      </button>
                    </div>
                  );
                })}

                {matchedScores.map((score) => (
                  <div
                    key={score.id}
                    className="flex flex-col justify-between border border-[#2D4032] bg-[#0D140F] p-3"
                  >
                    <div>
                      <span className="font-pixel text-[7px] text-[#F4C44E]">
                        🎼 MUTOPIA · {score.instrumentCategory.toUpperCase()}
                      </span>
                      <p className="mt-1 line-clamp-1 text-xs font-semibold text-[#F5EBD6]">
                        {score.title}
                      </p>
                      <p className="line-clamp-1 text-[11px] text-[#B8A88A]">
                        {score.composer}
                      </p>
                    </div>
                    <div className="mt-2.5 flex gap-2">
                      <a
                        href={score.pdfUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="pixel-btn bg-[#5A3E1B] px-2.5 py-1 font-pixel text-[8px] text-[#F5EBD6]"
                      >
                        📄 PDF
                      </a>
                      <button
                        type="button"
                        onClick={() => onOpenWing("music")}
                        className="pixel-btn bg-[#1E2E22] px-2.5 py-1 font-pixel text-[8px] text-[#F4C44E]"
                      >
                        OPEN WING →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <ArtworkDetailModal
        artwork={selectedArtwork}
        state={state}
        onClose={() => setSelectedArtwork(null)}
        onPatchState={onPatchState}
      />
    </div>
  );
}
