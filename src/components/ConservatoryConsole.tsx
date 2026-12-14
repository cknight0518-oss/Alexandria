"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAudioPlayer } from "@/components/AudioPlayerProvider";
import type { ConservatoryRoom } from "@/components/LivingConservatory";
import { MusicRevealOverlay } from "@/components/MusicRevealOverlay";
import { audioEngine } from "@/lib/audio-engine";
import {
  findMatchingRecordingForScore,
  findMatchingScoreForRecording,
} from "@/lib/music-match";
import {
  MUSIC_ERAS,
  MUSIC_INSTRUMENTS,
  type MusicRecording,
  type MusicRecordingsResponse,
  type MutopiaCatalog,
  type MutopiaScore,
} from "@/types/music";
import type { LibraryState, PatchStateInput } from "@/types/state";

let cachedMutopia: MutopiaCatalog | null = null;
let inFlightMutopia: Promise<MutopiaCatalog> | null = null;

async function loadMutopiaOnce(): Promise<MutopiaCatalog> {
  if (cachedMutopia) return cachedMutopia;
  if (!inFlightMutopia) {
    inFlightMutopia = fetch("/data/mutopia-catalog.json", {
      method: "GET",
      cache: "default",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as MutopiaCatalog;
        cachedMutopia = data;
        return data;
      })
      .finally(() => {
        inFlightMutopia = null;
      });
  }
  return inFlightMutopia;
}

const QUICK_COMPOSERS = [
  "Chopin",
  "Beethoven",
  "Bach",
  "Mozart",
  "Debussy",
  "Satie",
  "Joplin",
  "Schubert",
];

interface ConservatoryConsoleProps {
  room: ConservatoryRoom;
  onChangeRoom: (room: ConservatoryRoom) => void;
  state: LibraryState;
  kindleConfigured: boolean;
  onPatchState: (patch: PatchStateInput) => Promise<LibraryState>;
  onStateUpdated: (nextState: LibraryState) => void;
  onOpenSettings: () => void;
  onStartSearchSequence: (resultCount: number) => void;
  onStartMusicSurprise: () => void;
  onEndMusicSurprise: () => void;
  onResetConservatory: () => void;
  onEditMusicTastes: () => void;
}

const PAGE_SIZE = 36;

export function ConservatoryConsole({
  room,
  onChangeRoom,
  state,
  kindleConfigured,
  onStateUpdated,
  onOpenSettings,
  onStartSearchSequence,
  onStartMusicSurprise,
  onEndMusicSurprise,
  onResetConservatory,
  onEditMusicTastes,
}: ConservatoryConsoleProps) {
  const { playTrack, currentTrack, isPlaying } = useAudioPlayer();
  const tab = room;
  const [scores, setScores] = useState<MutopiaScore[]>(
    cachedMutopia?.scores ?? []
  );
  const [loadingScores, setLoadingScores] = useState(!cachedMutopia);

  const [query, setQuery] = useState("");
  const [selectedInstrument, setSelectedInstrument] = useState("");
  const [selectedEra, setSelectedEra] = useState("");
  const [activeLabel, setActiveLabel] = useState<string | null>(null);

  const [recordings, setRecordings] = useState<MusicRecording[]>([]);
  const [filteredScores, setFilteredScores] = useState<MutopiaScore[]>([]);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [scoresRevealed, setScoresRevealed] = useState(false);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);

  // Active modals (portaled cleanly above TopHud)
  const [selectedScore, setSelectedScore] = useState<MutopiaScore | null>(null);
  const [revealScore, setRevealScore] = useState<MutopiaScore | null>(null);
  const [selectedRec, setSelectedRec] = useState<MusicRecording | null>(null);
  const surpriseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scoreRevealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [scoreMatchedRec, setScoreMatchedRec] = useState<MusicRecording | null>(
    null
  );
  const [checkingScoreRec, setCheckingScoreRec] = useState(false);

  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const recMatchCacheRef = useRef<Map<string, MusicRecording | null>>(new Map());

  // Lazy-load mutopia-catalog.json on entering The Conservatory
  useEffect(() => {
    if (cachedMutopia) return;
    let active = true;
    loadMutopiaOnce()
      .then((cat) => {
        if (!active) return;
        setScores(cat.scores);
        setLoadingScores(false);
      })
      .catch(() => {
        if (active) setLoadingScores(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Escape key closes modals
  useEffect(() => {
    if (!selectedScore && !selectedRec) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedScore(null);
        setSelectedRec(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedScore, selectedRec]);

  // On-demand cross-match: when viewing a Mutopia score, check for a matching public-domain recording
  useEffect(() => {
    let active = true;

    queueMicrotask(() => {
      if (!active) return;

      if (!selectedScore) {
        setScoreMatchedRec(null);
        setCheckingScoreRec(false);
        return;
      }

      const cached = recMatchCacheRef.current.get(selectedScore.id);
      if (cached !== undefined) {
        setScoreMatchedRec(cached);
        setCheckingScoreRec(false);
        return;
      }

      // First check already-loaded recordings in memory
      const inMemory = findMatchingRecordingForScore(selectedScore, recordings);
      if (inMemory) {
        recMatchCacheRef.current.set(selectedScore.id, inMemory);
        setScoreMatchedRec(inMemory);
        setCheckingScoreRec(false);
        return;
      }

      setCheckingScoreRec(true);
      setScoreMatchedRec(null);

      const searchQ = `${selectedScore.composerLast} ${selectedScore.title.split("(")[0].slice(0, 32)}`.trim();
      fetch(
        `/api/v2/music/recordings?q=${encodeURIComponent(searchQ)}&limit=8`,
        { credentials: "same-origin" }
      )
        .then((res) => (res.ok ? res.json() : null))
        .then((data: MusicRecordingsResponse | null) => {
          if (!active) return;
          const found = data?.recordings?.length
            ? findMatchingRecordingForScore(selectedScore, data.recordings)
            : null;
          recMatchCacheRef.current.set(selectedScore.id, found);
          setScoreMatchedRec(found);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setCheckingScoreRec(false);
        });
    });

    return () => {
      active = false;
    };
  }, [selectedScore, recordings]);

  // Cross-match map: recording.id -> MutopiaScore
  const recordingScoreMatches = useMemo(() => {
    const map = new Map<string, MutopiaScore>();
    if (scores.length === 0) return map;
    for (const rec of recordings) {
      const matched = findMatchingScoreForRecording(rec, scores);
      if (matched) map.set(rec.id, matched);
    }
    return map;
  }, [recordings, scores]);

  const runRecordingsSearch = useCallback(
    async (q: string, era: string) => {
      audioEngine.playWhoosh();
      setLoadingRecs(true);
      setRecError(null);
      const label = [q.trim(), era].filter(Boolean).join(" · ") || "Classical & Early Recordings";
      setActiveLabel(label);
      onStartSearchSequence(16);

      try {
        const params = new URLSearchParams({ limit: "16" });
        if (q.trim()) params.set("q", q.trim());
        if (era) params.set("era", era);

        const res = await fetch(
          `/api/v2/music/recordings?${params.toString()}`,
          { credentials: "same-origin" }
        );
        const body = (await res.json().catch(() => null)) as
          | MusicRecordingsResponse
          | { error?: { message?: string } }
          | null;

        if (!res.ok) {
          throw new Error(
            (body && "error" in body ? body.error?.message : undefined) ??
              "Could not search public-domain recordings."
          );
        }
        const list = (body as MusicRecordingsResponse).recordings ?? [];
        setRecordings(list);
        onStartSearchSequence(list.length);
      } catch (err) {
        setRecError(
          err instanceof Error
            ? err.message
            : "Public-domain audio archive unavailable."
        );
      } finally {
        setLoadingRecs(false);
      }
    },
    [onStartSearchSequence]
  );

  const runScoresSearch = useCallback(
    (q: string, instrument: string, era: string) => {
      if (scoreRevealTimerRef.current) {
        clearTimeout(scoreRevealTimerRef.current);
        scoreRevealTimerRef.current = null;
      }
      audioEngine.playWhoosh();
      const needle = q.trim().toLowerCase();
      const matched = scores.filter((s) => {
        if (instrument && s.instrumentCategory !== instrument) return false;
        if (era && !s.style.toLowerCase().includes(era.toLowerCase().split(" ")[0])) {
          return false;
        }
        if (needle) {
          const hay = `${s.title} ${s.composer} ${s.opus ?? ""} ${s.instrument} ${s.style}`.toLowerCase();
          return hay.includes(needle);
        }
        return true;
      });
      const label = [q.trim(), instrument, era].filter(Boolean).join(" · ") || "All Mutopia Sheet Music";
      setActiveLabel(label);
      setFilteredScores(matched);
      setVisibleCount(PAGE_SIZE);
      onStartSearchSequence(matched.length);

      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (prefersReduced) {
        setScoresRevealed(true);
      } else {
        setScoresRevealed(false);
        scoreRevealTimerRef.current = setTimeout(() => {
          setScoresRevealed(true);
        }, 1050);
      }
    },
    [scores, onStartSearchSequence]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === "recordings") {
      void runRecordingsSearch(query, selectedEra);
    } else {
      runScoresSearch(query, selectedInstrument, selectedEra);
    }
  };

  const handleSurpriseMe = () => {
    if (scores.length === 0) return;
    if (surpriseTimerRef.current) clearTimeout(surpriseTimerRef.current);

    const tastes = state.musicTastes;
    const preferred = scores.filter((s) => {
      if (!tastes) return true;
      const instOk =
        tastes.instruments.length === 0 ||
        tastes.instruments.includes(s.instrumentCategory);
      const eraOk =
        tastes.eras.length === 0 ||
        tastes.eras.some((e) =>
          s.style.toLowerCase().includes(e.toLowerCase().split(" ")[0])
        );
      return instOk && eraOk;
    });
    const pool = preferred.length > 0 ? preferred : scores;
    const pick = pool[Math.floor(Math.random() * pool.length)];

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      setActionMsg(null);
      setSelectedScore(pick);
      return;
    }

    setSelectedScore(null);
    setSelectedRec(null);
    setRevealScore(null);
    onStartMusicSurprise();

    surpriseTimerRef.current = setTimeout(() => {
      setRevealScore(pick);
    }, 1550);
  };

  const handleMusicRevealComplete = useCallback(
    (score: MutopiaScore) => {
      if (surpriseTimerRef.current) clearTimeout(surpriseTimerRef.current);
      setRevealScore(null);
      onEndMusicSurprise();
      setActionMsg(null);
      setSelectedScore(score);
    },
    [onEndMusicSurprise]
  );

  const handleSaveMediaToDrive = async (params: {
    url: string;
    filename: string;
    wing: "audio" | "sheetMusic";
    mimeType: string;
  }) => {
    setActionBusy(params.wing);
    setActionMsg(null);
    audioEngine.playClick();
    try {
      const res = await fetch("/api/v2/drive/save", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
      const body = (await res.json().catch(() => null)) as
        | { folderName?: string; error?: { message?: string } }
        | null;
      if (!res.ok) {
        setActionMsg({
          type: "error",
          text: body?.error?.message ?? "Drive upload failed.",
        });
        return;
      }
      audioEngine.playSuccess();
      setActionMsg({
        type: "success",
        text: `Saved to Google Drive /${body?.folderName || (params.wing === "sheetMusic" ? "Sheet Music" : "Audio")}!`,
      });
    } catch {
      setActionMsg({ type: "error", text: "Network error saving to Drive." });
    } finally {
      setActionBusy(null);
    }
  };

  const handleSendScoreToKindle = async (score: MutopiaScore) => {
    if (!kindleConfigured) {
      setActionMsg({
        type: "error",
        text: "Configure your @kindle.com address in Settings first.",
      });
      return;
    }
    setActionBusy("kindle");
    setActionMsg(null);
    audioEngine.playClick();
    try {
      const res = await fetch("/api/v1/deliver", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          books: [
            {
              slug: score.id,
              title: score.title,
              author: score.composer,
              epubUrl: score.pdfUrl,
            },
          ],
          sendToKindle: true,
          saveToDrive: false,
        }),
      });
      const body = (await res.json().catch(() => null)) as
        | { state?: LibraryState; error?: { message?: string } }
        | null;
      if (!res.ok) {
        setActionMsg({
          type: "error",
          text: body?.error?.message ?? "Failed to send PDF to Kindle.",
        });
        return;
      }
      if (body?.state) onStateUpdated(body.state);
      audioEngine.playSuccess();
      setActionMsg({
        type: "success",
        text: "PDF sheet music delivered to your Kindle!",
      });
    } catch {
      setActionMsg({ type: "error", text: "Network error sending to Kindle." });
    } finally {
      setActionBusy(null);
    }
  };

  const triggerDownloadBoth = (rec: MusicRecording, score: MutopiaScore) => {
    audioEngine.playSuccess();
    window.open(score.pdfUrl, "_blank", "noopener,noreferrer");
    setTimeout(() => {
      window.open(rec.downloadUrl, "_blank", "noopener,noreferrer");
    }, 250);
  };

  const renderShelfTabs = () => (
    <div
      className="mx-auto mb-4 flex w-fit flex-wrap items-center justify-center gap-1.5 border-2 border-[#9C7828]/80 bg-[#121B14]/92 p-1 shadow-[0_4px_18px_rgba(0,0,0,0.7)]"
      role="tablist"
      aria-label="Conservatory Shelves"
    >
      {(
        [
          { id: "recordings", label: "← ♪ LISTENING PARLOR" },
          {
            id: "scores",
            label: `🎼 FOLIO CABINETS (${scores.length.toLocaleString()}) →`,
          },
        ] as const
      ).map((item) => {
        const active = tab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              if (tab !== item.id) {
                onChangeRoom(item.id);
                setActiveLabel(null);
                setRecError(null);
              }
            }}
            className={`px-3 py-1.5 font-pixel text-[8px] transition-colors sm:text-[9px] ${
              active
                ? "bg-[#9C7828] text-[#120D0A]"
                : "text-[#B8A88A] hover:bg-[#1E2E22] hover:text-[#F4C44E]"
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );

  const handleSearchAgain = () => {
    audioEngine.playClick();
    setActiveLabel(null);
    setRecError(null);
    onResetConservatory();
  };

  const renderModals = () => {
    if (typeof document === "undefined") return null;

    return (
      <>
        <MusicRevealOverlay
          score={revealScore}
          onComplete={handleMusicRevealComplete}
        />

        {/* Recording Detail Modal */}
        {selectedRec &&
          createPortal(
            <div
              className="fixed inset-0 z-[60] flex items-center justify-center bg-black/82 p-4 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
              aria-label={selectedRec.title}
              onClick={() => setSelectedRec(null)}
            >
              <div
                className="pixel-panel relative max-h-[90vh] w-full max-w-xl overflow-y-auto border-[#9C7828] bg-[#121B14] p-5 sm:p-6"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => setSelectedRec(null)}
                  className="pixel-btn absolute right-4 top-4 bg-[#1E2E22] px-2.5 py-1 font-pixel text-[9px] text-[#F4C44E]"
                >
                  ESC
                </button>

                <span className="border border-[#9C7828] bg-[#1E2E22] px-2 py-0.5 font-pixel text-[7px] text-[#F4C44E]">
                  {selectedRec.collection.toUpperCase()}
                </span>
                <h2 className="mt-2.5 pr-12 font-pixel text-xs leading-relaxed text-[#F4C44E] sm:text-sm">
                  {selectedRec.title}
                </h2>
                <p className="mt-1 text-sm text-[#F5EBD6]">
                  {selectedRec.composer}
                  {selectedRec.year ? ` · ${selectedRec.year}` : ""}
                </p>

                {/* Playback & Download */}
                <div className="mt-4 flex flex-wrap gap-2.5 border-t border-[#2D4032] pt-4">
                  <button
                    type="button"
                    onClick={() =>
                      playTrack({
                        id: selectedRec.id,
                        title: selectedRec.title,
                        subtitle: selectedRec.composer,
                        src: selectedRec.streamUrl,
                        kind: "music",
                        onJumpToItem: () => setSelectedRec(selectedRec),
                      })
                    }
                    className="pixel-btn bg-[#2D6A4F] px-4 py-2.5 font-pixel text-[9px] text-[#F5EBD6]"
                  >
                    {currentTrack?.id === selectedRec.id && isPlaying
                      ? "❚❚ PAUSE"
                      : "▶ PLAY IN MINI-PLAYER"}
                  </button>

                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() =>
                      void handleSaveMediaToDrive({
                        url: selectedRec.downloadUrl,
                        filename: `${selectedRec.composer} - ${selectedRec.title}.mp3`,
                        wing: "audio",
                        mimeType: "audio/mpeg",
                      })
                    }
                    className="pixel-btn bg-[#1E2E22] px-3.5 py-2.5 font-pixel text-[9px] text-[#F4C44E]"
                  >
                    {actionBusy === "audio" ? "SAVING..." : "SAVE MP3 TO DRIVE"}
                  </button>

                  <a
                    href={selectedRec.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="pixel-btn bg-[#5A3E1B] px-3.5 py-2.5 font-pixel text-[9px] text-[#F5EBD6]"
                  >
                    ⬇ MP3
                  </a>
                </div>

                {/* Signature Glowing Cross-Match Box: Recording -> Mutopia Score */}
                {(() => {
                  const matchedScore = recordingScoreMatches.get(selectedRec.id);
                  if (!matchedScore) return null;
                  return (
                    <div className="mt-4 border-2 border-[#F4C44E] bg-[#24331F]/90 p-3.5 shadow-[0_0_24px_rgba(244,196,78,0.38)]">
                      <p className="font-pixel text-[9px] text-[#F4C44E]">
                        ✦ MATCHING SHEET MUSIC FOUND (MUTOPIA)
                      </p>
                      <p className="mt-1 text-xs text-[#F5EBD6]">
                        {matchedScore.title} — {matchedScore.composer} (
                        {matchedScore.instrument})
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onChangeRoom("scores");
                            setActionMsg(null);
                            setSelectedRec(null);
                            setSelectedScore(matchedScore);
                          }}
                          className="pixel-btn border-[#F4C44E] bg-[#9C7828] px-3.5 py-2 font-pixel text-[8px] text-[#120D0A] shadow-[0_0_16px_rgba(244,196,78,0.65)]"
                        >
                          🎼 VIEW SHEET MUSIC
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            triggerDownloadBoth(selectedRec, matchedScore)
                          }
                          className="pixel-btn border-[#F4C44E] bg-[#2D6A4F] px-3.5 py-2 font-pixel text-[8px] text-[#F5EBD6] shadow-[0_0_16px_rgba(244,196,78,0.5)]"
                        >
                          ⬇ DOWNLOAD SONG + SCORE
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {actionMsg && (
                  <p
                    className={`mt-4 border px-3 py-2 text-xs ${
                      actionMsg.type === "success"
                        ? "border-[#2D6A4F] bg-[#163628]/90 text-[#B7E4C7]"
                        : "border-[#9E2A2B] bg-[#3B1212]/90 text-[#F5EBD6]"
                    }`}
                  >
                    {actionMsg.text}
                  </p>
                )}
              </div>
            </div>,
            document.body
          )}

        {/* Mutopia Sheet Music Detail Modal */}
        {selectedScore &&
          createPortal(
            <div
              className="fixed inset-0 z-[60] flex items-center justify-center bg-black/82 p-4 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
              aria-label={selectedScore.title}
              onClick={() => setSelectedScore(null)}
            >
              <div
                className="pixel-panel relative max-h-[90vh] w-full max-w-xl overflow-y-auto border-[#9C7828] bg-[#121B14] p-5 sm:p-6"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => setSelectedScore(null)}
                  className="pixel-btn absolute right-4 top-4 bg-[#1E2E22] px-2.5 py-1 font-pixel text-[9px] text-[#F4C44E]"
                >
                  ESC
                </button>

                <span className="border border-[#9C7828] bg-[#1E2E22] px-2 py-0.5 font-pixel text-[7px] text-[#F4C44E]">
                  MUTOPIA SHEET MUSIC · {selectedScore.style.toUpperCase()}
                </span>
                <h2 className="mt-2.5 pr-12 font-pixel text-xs leading-relaxed text-[#F4C44E] sm:text-sm">
                  {selectedScore.title}
                </h2>
                <p className="mt-1 text-sm text-[#F5EBD6]">
                  {selectedScore.composer}
                  {selectedScore.opus ? ` · ${selectedScore.opus}` : ""}
                </p>
                <p className="mt-1 text-xs text-[#B8A88A]">
                  Instrumentation: {selectedScore.instrument}
                </p>

                {/* Signature Glowing Cross-Match Box: Sheet Music -> Matching Recording */}
                {checkingScoreRec ? (
                  <p className="mt-3 text-xs text-[#B8A88A]">
                    Checking Conservatory recordings for a matching performance…
                  </p>
                ) : (
                  scoreMatchedRec && (
                    <div className="mt-4 border-2 border-[#F4C44E] bg-[#24331F]/90 p-3.5 shadow-[0_0_24px_rgba(244,196,78,0.38)]">
                      <p className="font-pixel text-[9px] text-[#F4C44E]">
                        ✦ MATCHING RECORDING FOUND!
                      </p>
                      <p className="mt-1 text-xs text-[#F5EBD6]">
                        {scoreMatchedRec.title} ({scoreMatchedRec.collection})
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            playTrack({
                              id: scoreMatchedRec.id,
                              title: scoreMatchedRec.title,
                              subtitle: scoreMatchedRec.composer,
                              src: scoreMatchedRec.streamUrl,
                              kind: "music",
                              onJumpToItem: () => {
                                setSelectedScore(null);
                                setSelectedRec(scoreMatchedRec);
                              },
                            });
                          }}
                          className="pixel-btn border-[#F4C44E] bg-[#9C7828] px-3.5 py-2 font-pixel text-[8px] text-[#120D0A] shadow-[0_0_16px_rgba(244,196,78,0.65)]"
                        >
                          {currentTrack?.id === scoreMatchedRec.id && isPlaying
                            ? "❚❚ PAUSE RECORDING"
                            : "♪ LISTEN TO RECORDING"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            triggerDownloadBoth(scoreMatchedRec, selectedScore)
                          }
                          className="pixel-btn border-[#F4C44E] bg-[#2D6A4F] px-3.5 py-2 font-pixel text-[8px] text-[#F5EBD6] shadow-[0_0_16px_rgba(244,196,78,0.5)]"
                        >
                          ⬇ DOWNLOAD SCORE + SONG
                        </button>
                      </div>
                    </div>
                  )
                )}

                {actionMsg && (
                  <div
                    className={`mt-4 border px-3 py-2 text-xs ${
                      actionMsg.type === "success"
                        ? "border-[#2D6A4F] bg-[#163628]/90 text-[#B7E4C7]"
                        : "border-[#9E2A2B] bg-[#3B1212]/90 text-[#F5EBD6]"
                    }`}
                  >
                    <p>{actionMsg.text}</p>
                    {!kindleConfigured && actionMsg.type === "error" && (
                      <button
                        type="button"
                        onClick={onOpenSettings}
                        className="mt-1.5 text-[#F4C44E] underline underline-offset-4"
                      >
                        Open Kindle Settings →
                      </button>
                    )}
                  </div>
                )}

                {/* Score Actions */}
                <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-[#2D4032] pt-4 sm:grid-cols-3">
                  <a
                    href={selectedScore.pdfUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="pixel-btn flex items-center justify-center bg-[#5A3E1B] px-3 py-2.5 text-center font-pixel text-[9px] text-[#F5EBD6]"
                  >
                    📄 OPEN PDF
                  </a>
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() =>
                      void handleSaveMediaToDrive({
                        url: selectedScore.pdfUrl,
                        filename: `${selectedScore.composer} - ${selectedScore.title}.pdf`,
                        wing: "sheetMusic",
                        mimeType: "application/pdf",
                      })
                    }
                    className="pixel-btn bg-[#2D6A4F] px-3 py-2.5 font-pixel text-[9px] text-[#F5EBD6]"
                  >
                    {actionBusy === "sheetMusic" ? "SAVING..." : "SAVE TO DRIVE"}
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() => void handleSendScoreToKindle(selectedScore)}
                    className="pixel-btn bg-[#9E2A2B] px-3 py-2.5 font-pixel text-[9px] text-[#F5EBD6]"
                  >
                    {actionBusy === "kindle" ? "SENDING..." : "SEND TO KINDLE"}
                  </button>
                </div>

                {selectedScore.midiUrl && (
                  <a
                    href={selectedScore.midiUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-block text-xs text-[#F4C44E] underline underline-offset-4"
                  >
                    Download MIDI sequence (.mid) ↗
                  </a>
                )}
              </div>
            </div>,
            document.body
          )}
      </>
    );
  };

  // Collapsed Results View
  if (activeLabel) {
    return (
      <div className="mx-auto w-full max-w-6xl space-y-5">
        {renderShelfTabs()}

        <div className="pixel-panel flex flex-wrap items-center justify-between gap-3 border-[#9C7828] bg-[#121B14]/92 px-4 py-2.5">
          <p className="text-xs text-[#F5EBD6] sm:text-sm">
            {loadingRecs ? (
              <span className="text-[#F4C44E]">
                Tuning the Conservatory archives…
              </span>
            ) : tab === "recordings" ? (
              <>
                Showing{" "}
                <strong className="text-[#F4C44E]">{recordings.length}</strong>{" "}
                verified public-domain recordings for{" "}
                <span className="text-[#F4C44E]">&lsquo;{activeLabel}&rsquo;</span>
              </>
            ) : (
              <>
                Showing{" "}
                <strong className="text-[#F4C44E]">
                  {filteredScores.length.toLocaleString()}
                </strong>{" "}
                sheet music scores for{" "}
                <span className="text-[#F4C44E]">&lsquo;{activeLabel}&rsquo;</span>
              </>
            )}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSearchAgain}
              className="pixel-btn bg-[#1E2E22] px-3 py-1.5 font-pixel text-[9px] text-[#F5EBD6]"
            >
              🔍 SEARCH AGAIN
            </button>
            <button
              type="button"
              onClick={handleSurpriseMe}
              className="pixel-btn bg-[#2D6A4F] px-3 py-1.5 font-pixel text-[9px] text-[#F4C44E]"
            >
              ✨ SURPRISE ME
            </button>
          </div>
        </div>

        {tab === "recordings" ? (
          recError ? (
            <div className="pixel-panel mx-auto max-w-md bg-[#121B14]/92 p-6 text-center">
              <p className="font-pixel text-[10px] text-[#F4C44E]">
                AUDIO ARCHIVE UNAVAILABLE
              </p>
              <p className="mt-2 text-xs text-[#B8A88A]">{recError}</p>
              <button
                type="button"
                onClick={handleSearchAgain}
                className="pixel-btn mt-4 bg-[#1E2E22] px-4 py-2 font-pixel text-[9px] text-[#F5EBD6]"
              >
                SEARCH AGAIN
              </button>
            </div>
          ) : loadingRecs ? (
            <div className="flex min-h-[220px] items-center justify-center">
              <p className="border border-[#9C7828]/80 bg-[#121B14]/88 px-4 py-2 font-pixel text-[9px] text-[#F4C44E]">
                ILLUMINATING THE CONSERVATORY...
              </p>
            </div>
          ) : recordings.length === 0 ? (
            <div className="pixel-panel mx-auto max-w-md bg-[#121B14]/92 p-6 text-center">
              <p className="font-pixel text-[10px] text-[#F4C44E]">
                NO RECORDINGS FOUND
              </p>
              <p className="mt-2 text-xs text-[#B8A88A]">
                Try searching a composer like Chopin, Bach, Beethoven, Debussy, or
                Joplin.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recordings.map((rec, idx) => {
                const matchedScore = recordingScoreMatches.get(rec.id);
                const playingThis = currentTrack?.id === rec.id && isPlaying;
                return (
                  <article
                    key={rec.id}
                    className="pixel-panel animate-shelf-emerge flex flex-col justify-between border-[#9C7828]/85 bg-[#121B14]/94 p-4 transition-all hover:border-[#F4C44E]"
                    style={{ animationDelay: `${Math.min(idx, 16) * 32}ms` }}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="border border-[#9C7828]/70 bg-[#1E2E22] px-2 py-0.5 font-pixel text-[7px] text-[#F4C44E]">
                          ♪ {rec.collection}
                        </span>
                        {matchedScore && (
                          <span className="border border-[#F4C44E] bg-[#362912] px-1.5 py-0.5 font-pixel text-[6px] text-[#F4C44E] shadow-[0_0_10px_rgba(244,196,78,0.5)]">
                            🎼 SCORE MATCH
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playClick();
                          setActionMsg(null);
                          setSelectedRec(rec);
                        }}
                        className="mt-2.5 block text-left"
                      >
                        <h3 className="line-clamp-2 text-sm font-semibold text-[#F5EBD6] hover:text-[#F4C44E]">
                          {rec.title}
                        </h3>
                        <p className="mt-1 line-clamp-1 text-xs text-[#B8A88A]">
                          {rec.composer}
                          {rec.year ? ` · ${rec.year}` : ""}
                        </p>
                      </button>
                    </div>

                    <div className="mt-4 space-y-2 border-t border-[#2D4032]/80 pt-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            playTrack({
                              id: rec.id,
                              title: rec.title,
                              subtitle: rec.composer,
                              src: rec.streamUrl,
                              kind: "music",
                              onJumpToItem: () => setSelectedRec(rec),
                            })
                          }
                          className="pixel-btn bg-[#2D6A4F] px-3 py-1.5 font-pixel text-[8px] text-[#F5EBD6]"
                        >
                          {playingThis ? "❚❚ PAUSE" : "▶ PLAY"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            audioEngine.playClick();
                            setActionMsg(null);
                            setSelectedRec(rec);
                          }}
                          className="pixel-btn bg-[#1E2E22] px-3 py-1.5 font-pixel text-[8px] text-[#F5EBD6]"
                        >
                          DETAILS
                        </button>
                      </div>

                      {/* Signature Glowing Cross-Match Buttons directly on card! */}
                      {matchedScore && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              audioEngine.playClick();
                              setActionMsg(null);
                              setSelectedScore(matchedScore);
                            }}
                            className="pixel-btn border-[#F4C44E] bg-[#9C7828] px-2.5 py-1 font-pixel text-[7px] text-[#120D0A] shadow-[0_0_12px_rgba(244,196,78,0.55)]"
                          >
                            🎼 VIEW SHEET MUSIC
                          </button>
                          <button
                            type="button"
                            onClick={() => triggerDownloadBoth(rec, matchedScore)}
                            className="pixel-btn border-[#F4C44E] bg-[#24382A] px-2.5 py-1 font-pixel text-[7px] text-[#F4C44E] shadow-[0_0_12px_rgba(244,196,78,0.4)]"
                          >
                            ⬇ BOTH
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : !scoresRevealed ? (
          <div className="flex min-h-[220px] items-center justify-center">
            <p className="border border-[#9C7828]/80 bg-[#121B14]/88 px-4 py-2 font-pixel text-[9px] tracking-wider text-[#F4C44E]">
              OPENING THE FOLIO CABINETS...
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredScores.slice(0, visibleCount).map((score, idx) => (
                <article
                  key={score.id}
                  className="pixel-panel animate-shelf-emerge flex flex-col justify-between border-[#9C7828]/85 bg-[#121B14]/94 p-4 transition-all hover:border-[#F4C44E]"
                  style={{ animationDelay: `${Math.min(idx, 16) * 28}ms` }}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="border border-[#9C7828]/70 bg-[#1E2E22] px-2 py-0.5 font-pixel text-[7px] text-[#F4C44E]">
                        🎼 {score.instrumentCategory.toUpperCase()}
                      </span>
                      <span className="text-[11px] text-[#B8A88A]">
                        {score.style}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playClick();
                        setActionMsg(null);
                        setSelectedScore(score);
                      }}
                      className="mt-2.5 block text-left"
                    >
                      <h3 className="line-clamp-2 text-sm font-semibold text-[#F5EBD6] hover:text-[#F4C44E]">
                        {score.title}
                      </h3>
                      <p className="mt-1 line-clamp-1 text-xs text-[#B8A88A]">
                        {score.composer}
                        {score.opus ? ` · ${score.opus}` : ""}
                      </p>
                    </button>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#2D4032]/80 pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playClick();
                        setActionMsg(null);
                        setSelectedScore(score);
                      }}
                      className="pixel-btn bg-[#2D6A4F] px-3 py-1.5 font-pixel text-[8px] text-[#F5EBD6]"
                    >
                      OPEN SCORE &amp; AUDIO
                    </button>
                    <a
                      href={score.pdfUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="pixel-btn bg-[#5A3E1B] px-3 py-1.5 font-pixel text-[8px] text-[#F5EBD6]"
                    >
                      📄 PDF
                    </a>
                  </div>
                </article>
              ))}
            </div>

            {visibleCount < filteredScores.length && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                  className="pixel-btn bg-[#1E2E22] px-5 py-2.5 font-pixel text-[10px] text-[#F4C44E]"
                >
                  LOAD MORE ({filteredScores.length - visibleCount} REMAINING)
                </button>
              </div>
            )}
          </>
        )}

        {renderModals()}
      </div>
    );
  }

  // Expanded Conservatory Search Console
  return (
    <div className="mx-auto w-full max-w-6xl">
      {renderShelfTabs()}
      <section className="pixel-panel mx-auto w-full max-w-2xl border-[#9C7828] bg-[#121B14]/92 p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-pixel text-[9px] text-[#F4C44E]">
              {tab === "recordings"
                ? "VERIFIED PUBLIC-DOMAIN RECORDINGS + INSTANT MUTOPIA CROSS-MATCH"
                : loadingScores
                  ? "OPENING THE SHEET MUSIC CABINETS..."
                  : `${scores.length.toLocaleString()} ENGRAVED MUTOPIA SCORES READY`}
            </p>
            <h1 className="mt-1.5 font-pixel text-xs text-[#F5EBD6] sm:text-sm">
              {tab === "recordings"
                ? "SEARCH THE CONSERVATORY"
                : "BROWSE SHEET MUSIC"}
            </h1>
          </div>
          <button
            type="button"
            onClick={onEditMusicTastes}
            className="border border-[#2D4032] bg-[#0D140F] px-2.5 py-1 text-xs text-[#B8A88A] hover:border-[#9C7828] hover:text-[#F4C44E]"
          >
            ✎ Music Tastes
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
            placeholder="Search composer, piece, or opus (e.g. Chopin Nocturne, Bach BWV, Joplin)..."
            className="flex-1 border-2 border-[#9C7828] bg-[#0B120D] px-3.5 py-2.5 text-sm text-[#F5EBD6] placeholder-[#B8A88A]/55 focus:border-[#F4C44E] focus:outline-none"
          />
          <button
            type="submit"
            className="pixel-btn bg-[#2D6A4F] px-5 py-2.5 font-pixel text-[10px] text-[#F5EBD6]"
          >
            SEARCH MUSIC
          </button>
        </form>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={scores.length === 0}
            onClick={handleSurpriseMe}
            className="pixel-btn bg-[#24382A] px-4 py-2 font-pixel text-[10px] text-[#F4C44E]"
          >
            ✨ SURPRISE ME
          </button>
          <button
            type="button"
            onClick={() =>
              tab === "recordings"
                ? void runRecordingsSearch("", "")
                : runScoresSearch("", "", "")
            }
            className="pixel-btn bg-[#1E2E22] px-3.5 py-2 font-pixel text-[9px] text-[#F5EBD6]"
          >
            {tab === "recordings"
              ? "♪ BROWSE CLASSICAL RECORDINGS"
              : "🎼 BROWSE ALL SCORES"}
          </button>
        </div>

        {/* Quick Composers */}
        <div className="mt-5 border-t border-[#2D4032] pt-4">
          <p className="font-pixel text-[8px] text-[#B8A88A]">COMPOSERS</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK_COMPOSERS.map((comp) => (
              <button
                key={comp}
                type="button"
                onClick={() => {
                  setQuery(comp);
                  if (tab === "recordings") {
                    void runRecordingsSearch(comp, selectedEra);
                  } else {
                    runScoresSearch(comp, selectedInstrument, selectedEra);
                  }
                }}
                className="border border-[#2D4032] bg-[#0D140F] px-2.5 py-1 text-xs text-[#F5EBD6] hover:border-[#F4C44E] hover:text-[#F4C44E]"
              >
                {comp}
              </button>
            ))}
          </div>
        </div>

        {/* Era / Instrument Chips */}
        <div className="mt-4">
          <p className="font-pixel text-[8px] text-[#B8A88A]">
            {tab === "scores" ? "INSTRUMENT" : "ERA"}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {tab === "scores"
              ? MUSIC_INSTRUMENTS.map((inst) => {
                  const active = selectedInstrument === inst;
                  return (
                    <button
                      key={inst}
                      type="button"
                      onClick={() => {
                        audioEngine.playClick();
                        setSelectedInstrument(active ? "" : inst);
                      }}
                      className={`border px-2.5 py-1 text-xs ${
                        active
                          ? "border-[#F4C44E] bg-[#24382A] text-[#F4C44E]"
                          : "border-[#2D4032] bg-[#0D140F] text-[#B8A88A] hover:border-[#F4C44E] hover:text-[#F5EBD6]"
                      }`}
                    >
                      {active ? `✓ ${inst}` : inst}
                    </button>
                  );
                })
              : MUSIC_ERAS.map((era) => {
                  const active = selectedEra === era;
                  return (
                    <button
                      key={era}
                      type="button"
                      onClick={() => {
                        audioEngine.playClick();
                        setSelectedEra(active ? "" : era);
                      }}
                      className={`border px-2.5 py-1 text-xs ${
                        active
                          ? "border-[#F4C44E] bg-[#24382A] text-[#F4C44E]"
                          : "border-[#2D4032] bg-[#0D140F] text-[#F4C44E] hover:border-[#F4C44E]"
                      }`}
                    >
                      {active ? `✓ ${era}` : era}
                    </button>
                  );
                })}
          </div>
        </div>
      </section>

      {renderModals()}
    </div>
  );
}
