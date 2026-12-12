"use client";

import { useCallback, useState } from "react";
import { useAudioPlayer } from "@/components/AudioPlayerProvider";
import { audioEngine } from "@/lib/audio-engine";
import type {
  LibriVoxAudiobook,
  LibriVoxSearchResponse,
} from "@/types/literature";

const QUICK_AUDIO_SEARCHES = [
  "Sherlock Holmes",
  "Pride and Prejudice",
  "Jane Austen",
  "Frankenstein",
  "Edgar Allan Poe",
  "Jules Verne",
  "Charles Dickens",
  "Mark Twain",
];

function formatChapterDuration(secs: number): string {
  if (!secs || secs <= 0) return "";
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

interface AudiobooksShelfProps {
  onStartSearchSequence: (resultCount: number) => void;
  onResetBookcase: () => void;
  onEnterVista: () => void;
}

export function AudiobooksShelf({
  onStartSearchSequence,
  onResetBookcase,
  onEnterVista,
}: AudiobooksShelfProps) {
  const { playTrack, currentTrack, isPlaying } = useAudioPlayer();

  const [query, setQuery] = useState("");
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [audiobooks, setAudiobooks] = useState<LibriVoxAudiobook[]>([]);
  const [selected, setSelected] = useState<LibriVoxAudiobook | null>(null);
  const [showListenHelp, setShowListenHelp] = useState(false);

  const searchLibriVox = useCallback(
    async (q: string) => {
      audioEngine.playWhoosh();
      setActiveLabel(q.trim() || "Featured Audiobooks");
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ limit: "24" });
        if (q.trim()) params.set("q", q.trim());

        const res = await fetch(
          `/api/v2/literature/librivox?${params.toString()}`,
          { credentials: "same-origin" }
        );
        const body = (await res.json().catch(() => null)) as
          | LibriVoxSearchResponse
          | { error?: { message?: string } }
          | null;

        if (!res.ok) {
          throw new Error(
            (body && "error" in body ? body.error?.message : undefined) ??
              "Failed to search LibriVox."
          );
        }
        const list = (body as LibriVoxSearchResponse).audiobooks ?? [];
        setAudiobooks(list);
        onStartSearchSequence(list.length);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not reach LibriVox."
        );
      } finally {
        setLoading(false);
      }
    },
    [onStartSearchSequence]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void searchLibriVox(query);
  };

  const handleSearchAgain = () => {
    audioEngine.playClick();
    setActiveLabel(null);
    setAudiobooks([]);
    setError(null);
    onResetBookcase();
  };

  if (!activeLabel) {
    return (
      <section className="pixel-panel mx-auto w-full max-w-2xl border-[#9C7828] bg-[#1E1019]/90 p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-pixel text-[9px] text-[#F4C44E]">
              UPPER LISTENING LOFT · 20,000+ LIBRIVOX AUDIOBOOKS
            </p>
            <h2 className="mt-1.5 font-pixel text-xs text-[#F5EBD6] sm:text-sm">
              SEARCH THE LISTENING LOFT
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              audioEngine.playClick();
              onEnterVista();
            }}
            className="pixel-btn bg-[#2C1622] px-3 py-1.5 font-pixel text-[8px] text-[#F4C44E]"
          >
            🪟 VIEW VISTA
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="mt-4 flex flex-col gap-2.5 sm:flex-row"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search audiobook title or author (e.g. Dracula, Poe, Austen)..."
            className="flex-1 border-2 border-[#9C7828] bg-[#140A10] px-3.5 py-2.5 text-sm text-[#F5EBD6] placeholder-[#B8A88A]/55 focus:border-[#F4C44E] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="pixel-btn bg-[#9E2A2B] px-5 py-2.5 font-pixel text-[10px] text-[#F5EBD6]"
          >
            SEARCH AUDIO
          </button>
        </form>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setQuery("");
              void searchLibriVox("");
            }}
            className="pixel-btn bg-[#3A1D2B] px-4 py-2 font-pixel text-[9px] text-[#F4C44E]"
          >
            🎧 BROWSE RECENT RECORDINGS
          </button>
        </div>

        <div className="mt-5 border-t border-[#4A2535] pt-4">
          <p className="font-pixel text-[8px] text-[#B8A88A]">CLASSIC LISTENS</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {QUICK_AUDIO_SEARCHES.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  setQuery(chip);
                  void searchLibriVox(chip);
                }}
                className="border border-[#4A2535] bg-[#1B0E16] px-2.5 py-1 text-xs text-[#F5EBD6] hover:border-[#F4C44E] hover:text-[#F4C44E]"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      {/* Slim Collapsed Loft Pill Bar */}
      <div className="pixel-panel flex flex-wrap items-center justify-between gap-3 bg-[#1E1019]/92 px-4 py-2.5">
        <p className="text-xs text-[#F5EBD6] sm:text-sm">
          {loading ? (
            <span className="text-[#F4C44E]">Winding the gramophone…</span>
          ) : (
            <>
              Showing{" "}
              <strong className="text-[#F4C44E]">
                {audiobooks.length.toLocaleString()}
              </strong>{" "}
              {audiobooks.length === 1 ? "audiobook" : "audiobooks"} for{" "}
              <span className="text-[#F4C44E]">&lsquo;{activeLabel}&rsquo;</span>
            </>
          )}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              audioEngine.playClick();
              onEnterVista();
            }}
            className="pixel-btn bg-[#3A1D2B] px-3 py-1.5 font-pixel text-[9px] text-[#F4C44E]"
          >
            🪟 VIEW VISTA
          </button>
          <button
            type="button"
            onClick={handleSearchAgain}
            className="pixel-btn bg-[#2A1B12] px-3 py-1.5 font-pixel text-[9px] text-[#F5EBD6]"
          >
            🔍 SEARCH AGAIN
          </button>
        </div>
      </div>

      {error ? (
        <div className="pixel-panel mx-auto max-w-md p-6 text-center">
          <p className="font-pixel text-[10px] text-[#F4C44E]">
            LIBRIVOX UNAVAILABLE
          </p>
          <p className="mt-2 text-xs text-[#B8A88A]">{error}</p>
          <button
            type="button"
            onClick={() => void searchLibriVox(query)}
            className="pixel-btn mt-4 bg-[#2A1B12] px-4 py-2 font-pixel text-[9px] text-[#F5EBD6]"
          >
            RETRY
          </button>
        </div>
      ) : loading && audiobooks.length === 0 ? (
        <div className="flex min-h-[220px] items-center justify-center">
          <p className="border border-[#9C7828]/80 bg-[#18110D]/85 px-4 py-2 font-pixel text-[9px] text-[#F4C44E]">
            WINDING THE GRAMOPHONE...
          </p>
        </div>
      ) : audiobooks.length === 0 ? (
        <div className="pixel-panel mx-auto max-w-md p-6 text-center">
          <p className="font-pixel text-[10px] text-[#F4C44E]">
            NO AUDIOBOOKS FOUND
          </p>
          <p className="mt-2 text-xs text-[#B8A88A]">
            Try searching by exact title start or author surname.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {audiobooks.map((ab) => {
            const playingThis = currentTrack?.id === ab.slug && isPlaying;
            return (
              <article
                key={ab.slug}
                className="pixel-panel flex flex-col justify-between p-4 transition-all hover:border-[#F4C44E]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="border border-[#9C7828]/70 bg-[#2A1B12] px-2 py-0.5 font-pixel text-[7px] text-[#F4C44E]">
                      🎧 {ab.totalTime || "AUDIOBOOK"}
                    </span>
                    <span className="text-[11px] text-[#B8A88A]">
                      {ab.chapters.length} ch.
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      setShowListenHelp(false);
                      setSelected(ab);
                    }}
                    className="mt-2.5 block text-left"
                  >
                    <h3 className="line-clamp-2 text-sm font-semibold text-[#F5EBD6] hover:text-[#F4C44E]">
                      {ab.title}
                    </h3>
                    <p className="mt-1 line-clamp-1 text-xs text-[#B8A88A]">
                      {ab.author}
                    </p>
                  </button>

                  {ab.description && (
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#B8A88A]/85">
                      {ab.description}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#472E1E]/80 pt-3">
                  {ab.previewStreamUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playClick();
                        playTrack({
                          id: ab.slug,
                          title: ab.title,
                          subtitle: `${ab.author} · Ch. 1 Preview`,
                          src: ab.previewStreamUrl!,
                          kind: "audiobook",
                          onJumpToItem: () => setSelected(ab),
                        });
                      }}
                      className="pixel-btn bg-[#472E1E] px-3 py-1.5 font-pixel text-[8px] text-[#F4C44E]"
                    >
                      {playingThis ? "❚❚ PAUSE" : "▶ PREVIEW"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      setShowListenHelp(false);
                      setSelected(ab);
                    }}
                    className="pixel-btn bg-[#2A1B12] px-3 py-1.5 font-pixel text-[8px] text-[#F5EBD6]"
                  >
                    CHAPTERS &amp; ZIP
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Audiobook Detail Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={selected.title}
          onClick={() => setSelected(null)}
        >
          <div
            className="pixel-panel relative max-h-[90vh] w-full max-w-2xl overflow-y-auto p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="pixel-btn absolute right-4 top-4 bg-[#2A1B12] px-2.5 py-1 font-pixel text-[9px] text-[#B8A88A] hover:text-[#F5EBD6]"
            >
              ESC
            </button>

            <span className="border border-[#9C7828] bg-[#2A1B12] px-2 py-0.5 font-pixel text-[7px] text-[#F4C44E]">
              LIBRIVOX PUBLIC-DOMAIN AUDIOBOOK
            </span>
            <h2 className="mt-2 pr-12 font-pixel text-xs leading-relaxed text-[#F4C44E] sm:text-sm">
              {selected.title}
            </h2>
            <p className="mt-1 text-sm text-[#F5EBD6]">{selected.author}</p>

            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              {selected.totalTime && (
                <span className="border border-[#472E1E] bg-[#120D0A] px-2 py-1 text-[#F4C44E]">
                  Duration: {selected.totalTime}
                </span>
              )}
              <span className="border border-[#472E1E] bg-[#120D0A] px-2 py-1 text-[#B8A88A]">
                {selected.chapters.length} chapters
              </span>
              <span className="border border-[#472E1E] bg-[#120D0A] px-2 py-1 text-[#B8A88A]">
                {selected.language}
              </span>
            </div>

            {selected.description && (
              <p className="mt-4 border-t border-[#472E1E] pt-3 text-sm leading-relaxed text-[#F5EBD6]/90">
                {selected.description}
              </p>
            )}

            {/* Primary Download & Preview Actions */}
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#472E1E] pt-4">
              {selected.previewStreamUrl && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      playTrack({
                        id: selected.slug,
                        title: selected.title,
                        subtitle: `${selected.author} · Ch. 1 Preview`,
                        src: selected.previewStreamUrl!,
                        kind: "audiobook",
                        onJumpToItem: () => setSelected(selected),
                      })
                    }
                    className="pixel-btn bg-[#472E1E] px-4 py-2.5 font-pixel text-[9px] text-[#F4C44E]"
                  >
                    {currentTrack?.id === selected.slug && isPlaying
                      ? "❚❚ PAUSE PREVIEW"
                      : "▶ PREVIEW CHAPTER 1"}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (currentTrack?.id !== selected.slug || !isPlaying) {
                        playTrack({
                          id: selected.slug,
                          title: selected.title,
                          subtitle: `${selected.author} · Ch. 1 Preview`,
                          src: selected.previewStreamUrl!,
                          kind: "audiobook",
                          onJumpToItem: () => setSelected(selected),
                        });
                      }
                      setSelected(null);
                      onEnterVista();
                    }}
                    className="pixel-btn bg-[#3A1D2B] px-4 py-2.5 font-pixel text-[9px] text-[#F4C44E]"
                  >
                    🪟 LISTEN IN VISTA
                  </button>
                </>
              )}

              {selected.zipUrl && (
                <a
                  href={selected.zipUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="pixel-btn bg-[#2D6A4F] px-4 py-2.5 font-pixel text-[9px] text-[#F5EBD6]"
                >
                  ⬇ DOWNLOAD TO DEVICE (ZIP)
                </a>
              )}
            </div>

            <p className="mt-2 text-[11px] text-[#B8A88A]">
              Note: Full audiobooks save directly to your device (not Google Drive)
              because unabridged MP3 archives can exceed 500 MB.
            </p>

            {/* Compatibility Guide */}
            <div className="mt-3">
              <button
                type="button"
                onClick={() => setShowListenHelp((v) => !v)}
                className="text-xs text-[#F4C44E] underline underline-offset-2 hover:text-[#F5EBD6]"
              >
                {showListenHelp
                  ? "Hide audiobook app compatibility"
                  : "Which apps play these downloads?"}
              </button>
              {showListenHelp && (
                <div className="mt-2 border border-[#472E1E] bg-[#120D0A]/90 p-3 text-xs leading-relaxed text-[#B8A88A]">
                  <p>
                    LibriVox audiobooks are standard, DRM-free{" "}
                    <strong className="text-[#F5EBD6]">MP3</strong> files bundled
                    in a ZIP archive.
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4">
                    <li>
                      <strong className="text-[#F5EBD6]">iPhone / iPad:</strong>{" "}
                      BookPlayer (free, opens ZIPs directly) or Apple Books
                    </li>
                    <li>
                      <strong className="text-[#F5EBD6]">Android:</strong> Voice
                      Audiobook Player or Smart AudioBook Player
                    </li>
                    <li>
                      <strong className="text-[#F5EBD6]">Desktop / Web:</strong>{" "}
                      VLC, Apple Books, or Google Drive
                    </li>
                    <li>
                      <strong className="text-[#F5EBD6]">
                        Spotify / YouTube Music / Audible:
                      </strong>{" "}
                      Spotify (Local Files) and YouTube Music (Uploads) play MP3s
                      without chapter bookmarking; Audible does not support
                      third-party MP3s.
                    </li>
                  </ul>
                </div>
              )}
            </div>

            {/* Chapter Preview List */}
            {selected.chapters.length > 0 && (
              <div className="mt-4 border-t border-[#472E1E] pt-3">
                <p className="font-pixel text-[8px] text-[#B8A88A]">
                  CHAPTER SAMPLES (TAP TO STREAM IN MINI-PLAYER)
                </p>
                <div className="mt-2 max-h-48 space-y-1 overflow-y-auto pr-1">
                  {selected.chapters.slice(0, 20).map((ch) => {
                    const chId = `${selected.slug}:ch:${ch.id}`;
                    const playingCh = currentTrack?.id === chId && isPlaying;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() =>
                          playTrack({
                            id: chId,
                            title: `${selected.title} — ${ch.title}`,
                            subtitle: selected.author,
                            src: ch.listenUrl,
                            kind: "audiobook",
                            onJumpToItem: () => setSelected(selected),
                          })
                        }
                        className="flex w-full items-center justify-between gap-2 border border-[#472E1E]/70 bg-[#1C120B] px-2.5 py-1.5 text-left text-xs text-[#F5EBD6] hover:border-[#F4C44E]"
                      >
                        <span className="truncate">
                          {playingCh ? "❚❚ " : "▶ "}
                          {ch.sectionNumber}. {ch.title}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-[#B8A88A]">
                          {formatChapterDuration(ch.playtimeSeconds)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
