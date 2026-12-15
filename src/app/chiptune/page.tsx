"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadStaticJsonOnce } from "@/lib/client/static-data";
import {
  ChiptunePlayer,
  DungeonAmbience,
  parseMidi,
  type ChipPreset,
  type ParsedMidi,
} from "@/lib/chiptune-synth";
import type { MutopiaCatalog, MutopiaScore } from "@/types/music";
import {
  BOSS_PALETTE,
  CONSOLE_THEMES,
  SecretConservatoryRoom,
  type ConsoleThemeId,
} from "./SecretConservatoryRoom";

type RoomPhase = "dormant" | "awakening" | "awake";
type VisualizerMode = "bars" | "falling";

const CONSOLE_THEME_LIST: ConsoleThemeId[] = [
  "phosphor",
  "gameboy",
  "virtualboy",
  "outrun",
];

const PRESETS: Array<{ id: ChipPreset; label: string; desc: string }> = [
  { id: "nes", label: "NES", desc: "Crisp pulse + triangle bass" },
  { id: "gameboy", label: "GAME BOY", desc: "Warm lo-fi handheld" },
  { id: "harpsichord", label: "8-BIT HARPSI", desc: "Plucky baroque synth" },
  { id: "cozy", label: "COZY STUDY", desc: "Soft low-pass triangle" },
];

const STYLE_FILTERS = [
  "All",
  "Baroque",
  "Classical",
  "Romantic",
  "Popular / Dance",
  "Renaissance",
  "Jazz",
];

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function ChiptunePrototypePage() {
  const [phase, setPhase] = useState<RoomPhase>("dormant");
  const [uiVisible, setUiVisible] = useState(false);
  const [ambienceActive, setAmbienceActive] = useState(false);
  const [roomView, setRoomView] = useState(false);

  const [scores, setScores] = useState<MutopiaScore[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [styleFilter, setStyleFilter] = useState("All");

  const [selectedScore, setSelectedScore] = useState<MutopiaScore | null>(null);
  const [parsedInfo, setParsedInfo] = useState<{
    notes: number;
    tracks: number;
    bpm: number;
    duration: number;
  } | null>(null);
  const [loadingMidi, setLoadingMidi] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [preset, setPreset] = useState<ChipPreset>("nes");
  const [tempoRate, setTempoRate] = useState(1.0);
  const [volume, setVolume] = useState(0.65);
  const [loop, setLoop] = useState(false);
  const [bossMode, setBossMode] = useState(false);
  const [themeId, setThemeId] = useState<ConsoleThemeId>("phosphor");
  const [vizMode, setVizMode] = useState<VisualizerMode>("bars");
  const preBossTempoRef = useRef(1.0);

  const playerRef = useRef<ChiptunePlayer | null>(null);
  const ambienceRef = useRef<DungeonAmbience | null>(null);
  const midiCacheRef = useRef<Map<string, ParsedMidi>>(new Map());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const roomRef = useRef<HTMLDivElement | null>(null);
  const smoothEnergyRef = useRef(0);
  const awakenStartedAtRef = useRef<number>(0);
  const phaseRef = useRef<RoomPhase>("dormant");
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  const pendingRandomPlayRef = useRef(false);

  // Initialize standalone player + spooky Zelda-dungeon ambience
  useEffect(() => {
    const ambience = new DungeonAmbience();
    const player = new ChiptunePlayer(() => {
      const playing = player.isPlaying();
      setIsPlaying(playing);
      setDuration(player.getDuration());
      if (!playing && phaseRef.current !== "dormant") {
        ambience.stop();
        setAmbienceActive(false);
      }
    });
    playerRef.current = player;
    ambienceRef.current = ambience;

    // Try immediate autoplay (works if navigated within site); otherwise unlock on first pointer move/down
    void ambience.tryStart().then((started) => {
      if (started) setAmbienceActive(true);
    });

    const unlockAmbience = () => {
      if (
        phaseRef.current === "dormant" &&
        ambienceRef.current &&
        !ambienceRef.current.isRunning()
      ) {
        void ambienceRef.current.tryStart().then((started) => {
          if (started && phaseRef.current === "dormant") {
            setAmbienceActive(true);
          }
        });
      }
    };

    window.addEventListener("pointerdown", unlockAmbience, { once: true });

    return () => {
      window.removeEventListener("pointerdown", unlockAmbience);
      player.dispose();
      ambience.dispose();
      playerRef.current = null;
      ambienceRef.current = null;
    };
  }, []);

  // Load Mutopia static index (filter to entries with midiUrl)
  useEffect(() => {
    let cancelled = false;
    loadStaticJsonOnce<MutopiaCatalog>("/data/mutopia-catalog.json")
      .then((data) => {
        if (cancelled) return;
        const withMidi = (data.scores ?? []).filter((s) => Boolean(s.midiUrl));
        setScores(withMidi);
        setCatalogLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMsg("Could not load /data/mutopia-catalog.json");
          setCatalogLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activePalette = bossMode ? BOSS_PALETTE : CONSOLE_THEMES[themeId];
  const paletteRef = useRef(activePalette);
  const vizModeRef = useRef<VisualizerMode>(vizMode);
  useEffect(() => {
    paletteRef.current = activePalette;
    vizModeRef.current = vizMode;
  }, [activePalette, vizMode]);

  // Animation loop: antique brass pipe organ -> digitizing scanline -> live phosphor bars OR falling notes
  useEffect(() => {
    let rafId = 0;

    // Classic cathedral arch height profile for 24 organ pipes (0.42 .. 0.92 of canvas height)
    const PIPE_COUNT = 24;
    const pipeMaxFrac = Array.from({ length: PIPE_COUNT }, (_, i) => {
      const dist = Math.abs(i - (PIPE_COUNT - 1) / 2) / ((PIPE_COUNT - 1) / 2);
      const arch = 0.9 - dist * dist * 0.42 + (i % 2 === 0 ? 0.03 : -0.02);
      return Math.max(0.42, Math.min(0.93, arch));
    });

    const render = () => {
      const player = playerRef.current;
      const pal = paletteRef.current;
      const songTime = player ? player.getCurrentTime() : 0;
      if (player) {
        setCurrentTime(songTime);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          const now = performance.now();

          ctx.fillStyle = "#080A0B";
          ctx.fillRect(0, 0, w, h);

          const awakenElapsed =
            phase === "dormant" ? 0 : now - awakenStartedAtRef.current;
          const digitizeProgress =
            phase === "dormant" ? 0 : Math.min(1, awakenElapsed / 1150);
          const scanY = h - digitizeProgress * (h + 24);

          if (digitizeProgress > 0) {
            ctx.fillStyle = `rgba(${pal.primaryRgb}, ${(0.1 * digitizeProgress).toFixed(3)})`;
            for (let x = 0; x < w; x += 24) {
              ctx.fillRect(x, Math.max(0, scanY), 1, h - Math.max(0, scanY));
            }
            for (
              let y = Math.max(0, Math.floor(scanY / 18) * 18);
              y < h;
              y += 18
            ) {
              ctx.fillRect(0, y, w, 1);
            }
          }

          const energies = new Float32Array(PIPE_COUNT);
          const barColors: string[] = new Array(PIPE_COUNT).fill(pal.primary);

          if (phase !== "dormant") {
            if (awakenElapsed < 1400) {
              const p = awakenElapsed / 1400;
              for (let i = 0; i < PIPE_COUNT; i++) {
                const d =
                  Math.abs(i - (PIPE_COUNT - 1) / 2) / (PIPE_COUNT / 2);
                const wave = Math.sin(
                  Math.max(0, p * 1.45 - d * 0.4) * Math.PI
                );
                const surge = Math.max(0, wave) * (1 - p * 0.4) * 0.78;
                if (surge > energies[i]) {
                  energies[i] = surge;
                  barColors[i] = i % 2 === 0 ? pal.primary : pal.secondary;
                }
              }
            }

            if (player) {
              for (const n of player.recentNotes) {
                const age = now - n.startedAt;
                if (age < 0 || age > n.durationMs + 280) continue;
                const decay =
                  age <= n.durationMs
                    ? 1 - (age / Math.max(120, n.durationMs)) * 0.35
                    : Math.max(0, 1 - (age - n.durationMs) / 280);
                const band = Math.max(
                  0,
                  Math.min(
                    PIPE_COUNT - 1,
                    Math.floor(((n.midi - 32) / 68) * PIPE_COUNT)
                  )
                );
                const energy = decay * (0.45 + 0.55 * n.velocity);
                if (energy > energies[band]) {
                  energies[band] = energy;
                  barColors[band] =
                    n.voice === "bass"
                      ? pal.primary
                      : n.voice === "lead"
                        ? pal.secondary
                        : n.voice === "perc"
                          ? pal.peak
                          : pal.tertiary;
                }
              }
            }
          }

          const padX = 24;

          if (roomRef.current) {
            let sum = 0;
            for (let i = 0; i < PIPE_COUNT; i++) sum += energies[i];
            const targetEnergy = Math.min(1, (sum / PIPE_COUNT) * 3.2);
            smoothEnergyRef.current +=
              (targetEnergy - smoothEnergyRef.current) * 0.14;
            roomRef.current.style.setProperty(
              "--room-energy",
              smoothEnergyRef.current.toFixed(3)
            );
          }

          const baseBottom = h - 18;
          const usableW = w - padX * 2;
          const slotW = usableW / PIPE_COUNT;
          const pipeW = Math.max(8, Math.floor(slotW - 6));
          const segH = 7;
          const segGap = 3;

          const showFallingNotes =
            phase === "awake" &&
            digitizeProgress >= 1 &&
            vizModeRef.current === "falling" &&
            player !== null;

          if (showFallingNotes && player) {
            // ---- MODE B: FALLING PIXEL NOTES (Synthesia on the 24 Organ Lanes) ----
            const lookaheadSec = 2.1;
            const keyTop = baseBottom - 10;
            const pxPerSec = (keyTop - 8) / lookaheadSec;

            ctx.fillStyle = `rgba(${pal.primaryRgb}, 0.06)`;
            for (let i = 0; i < PIPE_COUNT; i++) {
              const x = Math.round(padX + i * slotW + (slotW - pipeW) / 2);
              ctx.fillRect(x, 8, pipeW, keyTop - 8);
            }

            const activeKey = new Uint8Array(PIPE_COUNT);
            const upcoming = player.getNotesInWindow(
              songTime,
              songTime + lookaheadSec
            );

            for (const n of upcoming) {
              if (n.channel === 9) continue;
              const lane = Math.max(
                0,
                Math.min(
                  PIPE_COUNT - 1,
                  Math.floor(((n.midi - 32) / 68) * PIPE_COUNT)
                )
              );
              const x = Math.round(padX + lane * slotW + (slotW - pipeW) / 2);
              const noteBottomY = keyTop - (n.time - songTime) * pxPerSec;
              const noteTopY =
                keyTop - (n.time + n.duration - songTime) * pxPerSec;

              const drawTop = Math.max(6, Math.round(noteTopY));
              const drawBottom = Math.min(keyTop, Math.round(noteBottomY));
              const drawH = Math.max(5, drawBottom - drawTop);

              if (drawBottom <= 6 || drawTop >= keyTop) continue;

              const isStriking =
                n.time <= songTime && n.time + n.duration >= songTime;
              if (isStriking) activeKey[lane] = 1;

              const color =
                n.midi < 54
                  ? pal.primary
                  : n.midi >= 64
                    ? pal.secondary
                    : pal.tertiary;

              ctx.fillStyle = isStriking ? pal.peak : color;
              ctx.fillRect(x, drawTop, pipeW, drawH);

              ctx.fillStyle = "rgba(255,255,255,0.28)";
              ctx.fillRect(x + 2, drawTop + 1, Math.max(2, pipeW - 5), 2);
            }

            // 24 Glowing Organ Keys at the base windchest
            for (let i = 0; i < PIPE_COUNT; i++) {
              const x = Math.round(padX + i * slotW + (slotW - pipeW) / 2);
              const hit = activeKey[i] === 1;
              ctx.fillStyle = hit
                ? pal.peak
                : `rgba(${pal.primaryRgb}, 0.25)`;
              ctx.fillRect(x, keyTop + 1, pipeW, 10);
              if (hit) {
                ctx.fillStyle = `rgba(${pal.secondaryRgb}, 0.45)`;
                ctx.fillRect(x - 2, keyTop - 4, pipeW + 4, 5);
              }
            }
          } else {
            // ---- MODE A: ANTIQUE BRASS ORGAN -> DIGITIZED EQUALIZER BARS ----
            for (let i = 0; i < PIPE_COUNT; i++) {
              const x = Math.round(padX + i * slotW + (slotW - pipeW) / 2);
              const fullPipeH = Math.round(pipeMaxFrac[i] * (baseBottom - 10));
              const pipeTop = baseBottom - fullPipeH;

              if (scanY > pipeTop) {
                const brassBottom = Math.min(baseBottom, Math.ceil(scanY));
                const brassH = Math.max(0, brassBottom - pipeTop);

                if (brassH > 0) {
                  ctx.fillStyle = i % 2 === 0 ? "#4D3B21" : "#40311B";
                  ctx.fillRect(x, pipeTop, pipeW, brassH);

                  ctx.fillStyle = i % 2 === 0 ? "#7D6238" : "#6B532E";
                  ctx.fillRect(
                    x + 2,
                    pipeTop,
                    Math.max(2, Math.floor(pipeW * 0.28)),
                    brassH
                  );

                  ctx.fillStyle = "#22180D";
                  ctx.fillRect(x + pipeW - 3, pipeTop, 3, brassH);

                  ctx.fillStyle = "#9C7C46";
                  ctx.fillRect(x - 1, pipeTop, pipeW + 2, 3);

                  const mouthY = baseBottom - 36;
                  if (mouthY > pipeTop + 8 && mouthY < brassBottom - 4) {
                    const breath =
                      0.18 + 0.16 * Math.sin(now * 0.0022 + i * 0.45);
                    ctx.fillStyle = "#120D08";
                    ctx.fillRect(x + 2, mouthY, pipeW - 4, 8);
                    ctx.fillStyle = `rgba(${pal.primaryRgb}, ${breath.toFixed(3)})`;
                    ctx.fillRect(x + 3, mouthY + 2, pipeW - 6, 3);
                  }
                }
              }

              if (digitizeProgress > 0 && scanY < baseBottom) {
                const digiTop = Math.max(pipeTop, Math.floor(scanY));

                ctx.fillStyle = `rgba(${pal.primaryRgb}, 0.075)`;
                for (
                  let y = baseBottom - segH;
                  y >= digiTop;
                  y -= segH + segGap
                ) {
                  ctx.fillRect(x, y, pipeW, segH);
                }

                const activeVal = energies[i];
                const activePx = Math.round(activeVal * fullPipeH);
                const totalSegs = Math.floor(activePx / (segH + segGap));

                for (let s = 0; s < totalSegs; s++) {
                  const y = baseBottom - (s + 1) * (segH + segGap);
                  if (y < digiTop) break;
                  const isPeak = s === totalSegs - 1;
                  ctx.fillStyle = isPeak ? pal.peak : barColors[i];
                  ctx.fillRect(x, y, pipeW, segH);

                  if (!isPeak) {
                    ctx.fillStyle = "rgba(255,255,255,0.22)";
                    ctx.fillRect(x + 2, y + 1, Math.max(2, pipeW - 6), 2);
                  }
                }
              }
            }
          }

          ctx.fillStyle = phase === "dormant" ? "#261B11" : "#12171A";
          ctx.fillRect(10, baseBottom + 2, w - 20, 12);
          ctx.fillStyle =
            phase === "dormant"
              ? "rgba(156, 120, 40, 0.45)"
              : `rgba(${pal.primaryRgb}, 0.6)`;
          ctx.fillRect(10, baseBottom + 2, w - 20, 2);

          if (phase !== "dormant" && digitizeProgress < 1) {
            ctx.fillStyle = `rgba(${pal.primaryRgb}, 0.92)`;
            ctx.fillRect(8, Math.round(scanY), w - 16, 3);
            ctx.fillStyle = `rgba(${pal.primaryRgb}, 0.22)`;
            ctx.fillRect(8, Math.round(scanY) - 6, w - 16, 15);

            for (let g = 0; g < 18; g++) {
              const gx = Math.floor(
                ((Math.sin(g * 73.1 + now * 0.02) + 1) * 0.5) * (w - 32) + 16
              );
              const gy = Math.round(
                scanY + Math.cos(g * 41.7 + now * 0.03) * 14
              );
              ctx.fillStyle = g % 2 === 0 ? pal.peak : pal.primary;
              ctx.fillRect(gx, gy, 5, 5);
            }
          }

          if (digitizeProgress > 0) {
            ctx.fillStyle = `rgba(0, 0, 0, ${(0.22 * digitizeProgress).toFixed(3)})`;
            for (let y = Math.max(0, Math.floor(scanY)); y < h; y += 3) {
              ctx.fillRect(0, y, w, 1);
            }
          }
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [phase]);

  const loadAndPlay = useCallback(async (score: MutopiaScore) => {
    if (!score.midiUrl || !playerRef.current) return;
    // Unlock Web Audio synchronously inside the user tap for iOS Safari / mobile
    playerRef.current.unlock();
    ambienceRef.current?.stop();
    setAmbienceActive(false);
    setSelectedScore(score);
    setErrorMsg(null);
    setLoadingMidi(true);

    try {
      let parsed = midiCacheRef.current.get(score.id);
      if (!parsed) {
        const res = await fetch(
          `/api/chiptune/midi?url=${encodeURIComponent(score.midiUrl)}`
        );
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || `HTTP ${res.status}`);
        }
        const buf = await res.arrayBuffer();
        parsed = parseMidi(buf);
        if (parsed.notes.length === 0) {
          throw new Error("MIDI file contains no playable notes.");
        }
        midiCacheRef.current.set(score.id, parsed);
      }

      playerRef.current.load(parsed);
      setParsedInfo({
        notes: parsed.notes.length,
        tracks: parsed.trackCount,
        bpm: parsed.initialBpm,
        duration: parsed.duration,
      });
      setDuration(parsed.duration);
      setCurrentTime(0);
      playerRef.current.play();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load MIDI");
    } finally {
      setLoadingMidi(false);
    }
  }, []);

  // Triggered when the user touches the glowing button on the phosphor
  const handleAwaken = useCallback(() => {
    if (phase !== "dormant") return;

    playerRef.current?.unlock();
    awakenStartedAtRef.current = performance.now();
    ambienceRef.current?.stopWithAwakenChime();
    setAmbienceActive(false);
    setPhase("awakening");

    // Pick a random song immediately (or queue it if catalog is still downloading)
    if (scores.length > 0) {
      const randomScore = scores[Math.floor(Math.random() * scores.length)];
      void loadAndPlay(randomScore);
    } else {
      pendingRandomPlayRef.current = true;
    }

    // Fade in the rest of the UI smoothly right after the organ pipes finish digitizing
    setTimeout(() => {
      setPhase("awake");
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setUiVisible(true));
      });
    }, 1150);
  }, [phase, scores, loadAndPlay]);

  // If the user tapped Awaken before the catalog finished downloading, play immediately once ready
  useEffect(() => {
    if (pendingRandomPlayRef.current && scores.length > 0) {
      pendingRandomPlayRef.current = false;
      const randomScore = scores[Math.floor(Math.random() * scores.length)];
      void loadAndPlay(randomScore);
    }
  }, [scores, loadAndPlay]);

  // Curated quick-start picks found dynamically in the catalog
  const quickPicks = useMemo(() => {
    if (scores.length === 0) return [];
    const matchers: Array<{ label: string; test: (s: MutopiaScore) => boolean }> = [
      {
        label: "Bach",
        test: (s) =>
          s.composerLast === "bach" &&
          /inventio|prelude|fugue|goldberg|toccata|minuet/i.test(s.title),
      },
      {
        label: "Chopin",
        test: (s) =>
          s.composerLast === "chopin" && /nocturne|waltz|prelude/i.test(s.title),
      },
      {
        label: "Beethoven",
        test: (s) =>
          s.composerLast === "beethoven" &&
          /sonata|elise|bagatelle|moonlight/i.test(s.title),
      },
      {
        label: "Joplin",
        test: (s) => s.composerLast === "joplin",
      },
      {
        label: "Mozart",
        test: (s) =>
          s.composerLast === "mozart" && /sonata|rondo|alla turca/i.test(s.title),
      },
      {
        label: "Satie",
        test: (s) => s.composerLast === "satie",
      },
    ];

    const picks: MutopiaScore[] = [];
    const seen = new Set<string>();
    for (const m of matchers) {
      const found = scores.find((s) => !seen.has(s.id) && m.test(s));
      if (found) {
        picks.push(found);
        seen.add(found.id);
      }
    }
    return picks;
  }, [scores]);

  const filteredScores = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scores.filter((s) => {
      if (styleFilter !== "All") {
        if (!s.style.toLowerCase().includes(styleFilter.toLowerCase())) {
          return false;
        }
      }
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.composer.toLowerCase().includes(q) ||
        (s.opus ?? "").toLowerCase().includes(q) ||
        s.instrument.toLowerCase().includes(q) ||
        s.style.toLowerCase().includes(q)
      );
    });
  }, [scores, query, styleFilter]);

  const playRandom = () => {
    const pool = filteredScores.length > 0 ? filteredScores : scores;
    if (pool.length === 0) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    void loadAndPlay(pick);
  };

  const showFullUi = phase === "awake" && !roomView;
  const centeredMonolithMode = phase !== "awake" || roomView;

  return (
    <div className="relative min-h-screen text-[#F5EBD6]">
      {/* Living Retro-Future Secret Room Backdrop */}
      <SecretConservatoryRoom
        awakened={phase !== "dormant"}
        isPlaying={isPlaying || phase === "awakening"}
        themeId={themeId}
        bossMode={bossMode}
        roomRef={roomRef}
      />

      {/* Subtle floating exit/restore pill ONLY when in Admire Room mode */}
      {phase === "awake" && roomView && (
        <div className="fixed bottom-5 right-5 z-30 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setVizMode((m) => (m === "bars" ? "falling" : "bars"))}
            className="pixel-btn bg-[#101815]/85 px-3 py-2 font-pixel text-[9px] text-[#F5EBD6] backdrop-blur-sm"
          >
            {vizMode === "bars" ? "🎼 FALLING" : "📊 BARS"}
          </button>
          <button
            type="button"
            onClick={() => {
              if (isPlaying) {
                playerRef.current?.pause();
                ambienceRef.current?.stop();
                setAmbienceActive(false);
              } else {
                playerRef.current?.play();
              }
            }}
            className="pixel-btn bg-[#101815]/85 px-3 py-2 font-pixel text-[9px] text-[#5EEAD4] backdrop-blur-sm"
          >
            {isPlaying ? "⏸" : "▶"}
          </button>
          <button
            type="button"
            onClick={() => setRoomView(false)}
            className="pixel-btn bg-[#16120E]/85 px-3 py-2 font-pixel text-[9px] text-[#F4C44E] backdrop-blur-sm"
          >
            📜 SHOW CONTROLS
          </button>
        </div>
      )}

      {/* Subtle ambience hint in dormant state if browser blocked initial autoplay */}
      {phase === "dormant" && !ambienceActive && (
        <div className="pointer-events-none fixed bottom-5 left-1/2 z-20 -translate-x-1/2 font-mono text-[11px] tracking-widest text-[#5EEAD4]/40">
          touch anywhere to listen...
        </div>
      )}

      <main
        className={`relative z-10 mx-auto max-w-5xl px-4 sm:px-8 transition-all duration-1000 ${
          centeredMonolithMode
            ? "flex min-h-screen flex-col items-center justify-center py-8"
            : "py-6 space-y-5"
        }`}
      >
        {/* Header — hidden while dormant, awakening, or admiring the room */}
        {showFullUi && (
          <header
            className={`flex flex-wrap items-center justify-between gap-3 border-b border-[#5EEAD4]/25 pb-4 transition-all duration-1000 ${
              uiVisible ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-2"
            }`}
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="border border-[#5EEAD4]/45 bg-[#0A1F1B]/85 px-2 py-0.5 font-pixel text-[8px] tracking-wider text-[#5EEAD4]">
                  SECRET ANNEX • AUX-08
                </span>
                <span className="text-[11px] italic text-[#B8A88A]/85">
                  It&apos;s a secret to everybody...
                </span>
              </div>
              <h1 className="mt-2 font-pixel text-sm sm:text-base text-[#F4C44E] drop-shadow-[0_2px_12px_rgba(94,234,212,0.22)]">
                THE TEMPLE OF CHIMES
              </h1>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRoomView(true)}
                className="pixel-btn bg-[#131917]/90 px-3 py-2 font-pixel text-[9px] text-[#5EEAD4]"
              >
                🕯️ ADMIRE ROOM
              </button>
              <Link
                href="/"
                className="pixel-btn bg-[#1A130E]/90 px-3 py-2 font-pixel text-[9px] text-[#B8A88A] hover:text-[#F5EBD6]"
              >
                ← SLIP OUT
              </Link>
            </div>
          </header>
        )}

        {/* Central Pipe Organ -> Digitized Phosphor Media Player */}
        <section
          className={`w-full transition-all duration-1000 ${
            centeredMonolithMode
              ? "max-w-2xl p-2 sm:p-3"
              : "pixel-panel bg-[#13110E]/88 p-4 sm:p-5 space-y-4 backdrop-blur-[2px]"
          }`}
        >
          {/* Track Title Row (only when awake & not in Admire Room) */}
          {showFullUi && (
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] uppercase tracking-wider text-[#B8A88A]">
                  {loadingMidi
                    ? "Threading perforated roll..."
                    : selectedScore
                      ? `${selectedScore.composer} • ${selectedScore.style} • ${selectedScore.instrument}`
                      : `${scores.length.toLocaleString()} Mutopia rolls ready`}
                </div>
                <h2 className="mt-1 truncate font-pixel text-xs sm:text-sm text-[#F4C44E]">
                  {selectedScore ? selectedScore.title : "Select a roll below"}
                </h2>
                {parsedInfo && (
                  <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-[#B8A88A]">
                    <span>{parsedInfo.notes.toLocaleString()} notes</span>
                    <span>{parsedInfo.tracks} voices</span>
                    <span>~{Math.round(parsedInfo.bpm * tempoRate)} BPM</span>
                    {selectedScore?.pdfUrl && (
                      <a
                        href={selectedScore.pdfUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#5EEAD4] underline hover:text-white"
                      >
                        Sheet Music PDF ↗
                      </a>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={playRandom}
                disabled={scores.length === 0 || loadingMidi}
                className="pixel-btn bg-[#19463B] px-3 py-2 font-pixel text-[9px] text-[#E6FFFA]"
              >
                🎲 RANDOM ROLL
              </button>
            </div>
          )}

          {showFullUi && errorMsg && (
            <div className="border border-[#9E2A2B] bg-[#9E2A2B]/25 px-3 py-2 text-xs text-[#ffb3b3]">
              {errorMsg}
            </div>
          )}

          {/* The Arched Pipe Organ Alcove -> Digitized Equalizer / Falling Notes */}
          <div
            className={`relative overflow-hidden border-[4px] bg-[#080A0B] transition-all duration-1000 ${
              centeredMonolithMode
                ? "rounded-t-[130px] sm:rounded-t-[170px]"
                : "rounded-t-[48px]"
            }`}
            style={{
              borderColor:
                phase === "dormant"
                  ? "#2D2218"
                  : `rgba(${activePalette.primaryRgb}, 0.6)`,
              boxShadow:
                phase === "dormant"
                  ? "inset 0 24px 48px rgba(0,0,0,0.95), 0 18px 50px rgba(0,0,0,0.85)"
                  : `inset 0 0 28px rgba(0,0,0,0.95), 0 0 42px rgba(${activePalette.primaryRgb}, 0.24)`,
            }}
          >
            <canvas
              ref={canvasRef}
              width={768}
              height={240}
              className={`block w-full transition-all duration-700 ${
                centeredMonolithMode
                  ? "h-[230px] sm:h-[290px]"
                  : "h-[148px] sm:h-[180px]"
              }`}
              style={{ imageRendering: "pixelated" }}
            />

            {/* Corner Brass Rivets (fade in once transformed into the phosphor deck) */}
            {phase !== "dormant" && (
              <>
                <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-1.5 w-1.5 bg-[#5EEAD4]/75" />
                <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-1.5 w-1.5 bg-[#5EEAD4]/75" />
              </>
            )}

            {/* Dormant State: Single Glowing Phosphor Button Resting on the Antique Organ */}
            {phase === "dormant" && (
              <div className="absolute inset-0 flex items-center justify-center pt-6">
                <button
                  type="button"
                  onClick={handleAwaken}
                  aria-label="Activate phosphor organ"
                  className="group relative flex h-16 w-16 cursor-pointer items-center justify-center rounded-full border-2 border-[#5EEAD4] bg-[#071D19]/88 text-[#5EEAD4] shadow-[0_0_28px_rgba(94,234,212,0.6),inset_0_0_16px_rgba(94,234,212,0.3)] transition-all duration-300 hover:scale-110 hover:border-[#F4C44E] hover:text-[#F4C44E] hover:shadow-[0_0_42px_rgba(244,196,78,0.7)] active:scale-95"
                >
                  {/* Pulsing outer halo */}
                  <span className="pointer-events-none absolute -inset-2 animate-ping rounded-full border border-[#5EEAD4]/40 [animation-duration:2.6s]" />
                  <svg
                    viewBox="0 0 24 24"
                    className="h-7 w-7 fill-current transition-transform duration-300 group-hover:scale-110"
                  >
                    <path d="M12 2v8M6.34 5.34a8 8 0 1 0 11.32 0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
                  </svg>
                </button>
              </div>
            )}

            {/* Minimal etched readout inside the digitized organ during Admire Room mode */}
            {phase === "awake" && roomView && selectedScore && (
              <div className="pointer-events-none absolute bottom-2 left-4 right-4 flex items-center justify-between text-[10px] tracking-wider text-[#5EEAD4]/80">
                <span className="truncate pr-4">
                  {selectedScore.title} — {selectedScore.composer}
                </span>
                <span className="shrink-0 font-mono">
                  {formatTime(currentTime)} / {formatTime(duration)}
                </span>
              </div>
            )}
          </div>

          {/* Player Controls (fade in around the phosphor once awake; hidden in Admire Room) */}
          {showFullUi && (
            <div
              className={`space-y-4 transition-opacity duration-1000 ${
                uiVisible ? "opacity-100" : "opacity-0"
              }`}
            >
              {/* Scrub Bar */}
              <div className="flex items-center gap-3 text-xs text-[#B8A88A]">
                <span className="w-10 text-right">{formatTime(currentTime)}</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, duration)}
                  step={0.1}
                  value={Math.min(currentTime, Math.max(1, duration))}
                  disabled={!selectedScore}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    playerRef.current?.seek(v);
                    setCurrentTime(v);
                  }}
                  className="h-2 flex-1 cursor-pointer accent-[#5EEAD4]"
                />
                <span className="w-10">{formatTime(duration)}</span>
              </div>

              {/* Transport + Sound Chip Presets */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!selectedScore || loadingMidi}
                    onClick={() => {
                      if (isPlaying) {
                        playerRef.current?.pause();
                        ambienceRef.current?.stop();
                        setAmbienceActive(false);
                      } else {
                        playerRef.current?.play();
                      }
                    }}
                    className="pixel-btn bg-[#F4C44E] px-4 py-2 font-pixel text-[10px] text-[#120D0A]"
                  >
                    {isPlaying ? "⏸ PAUSE" : "▶ PLAY"}
                  </button>

                  <button
                    type="button"
                    disabled={!selectedScore}
                    onClick={() => {
                      playerRef.current?.stop();
                      ambienceRef.current?.stop();
                      setAmbienceActive(false);
                    }}
                    className="pixel-btn bg-[#2A1B12] px-3 py-2 font-pixel text-[10px] text-[#F5EBD6]"
                  >
                    ■ STOP
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next = !loop;
                      setLoop(next);
                      playerRef.current?.setLoop(next);
                    }}
                    className={`pixel-btn px-3 py-2 font-pixel text-[10px] ${
                      loop
                        ? "bg-[#5EEAD4] text-[#081412]"
                        : "bg-[#2A1B12] text-[#B8A88A]"
                    }`}
                  >
                    ↻ LOOP
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !bossMode;
                      setBossMode(next);
                      playerRef.current?.setBossMode(next);
                      if (next) {
                        preBossTempoRef.current = tempoRate;
                        const boosted = Math.max(tempoRate, 1.25);
                        setTempoRate(boosted);
                        playerRef.current?.setTempoRate(boosted);
                      } else {
                        const restored = preBossTempoRef.current;
                        setTempoRate(restored);
                        playerRef.current?.setTempoRate(restored);
                      }
                    }}
                    title="Adds an 8-bit NES drumline, gritty overdrive, and boss-fight visuals"
                    className={`pixel-btn px-3 py-2 font-pixel text-[10px] ${
                      bossMode
                        ? "border-[#FF3B30] bg-[#7F1D1D] text-[#FFFBEB] shadow-[0_0_18px_rgba(255,59,48,0.65)]"
                        : "bg-[#2A1B12] text-[#F4C44E]"
                    }`}
                  >
                    🔥 BOSS
                  </button>
                </div>

                {/* Live Sound Chip Presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      title={p.desc}
                      onClick={() => {
                        setPreset(p.id);
                        playerRef.current?.setPreset(p.id);
                      }}
                      className={`pixel-btn px-2.5 py-1.5 font-pixel text-[9px] ${
                        preset === p.id
                          ? "border-[#5EEAD4] bg-[#12332C] text-[#5EEAD4]"
                          : "bg-[#16110D] text-[#B8A88A]"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Console Color Modes + Visualizer Mode Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#9C7828]/25 pt-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 font-pixel text-[8px] text-[#B8A88A]">
                    CRT:
                  </span>
                  {CONSOLE_THEME_LIST.map((id) => {
                    const t = CONSOLE_THEMES[id];
                    const selected = !bossMode && themeId === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          if (bossMode) {
                            setBossMode(false);
                            playerRef.current?.setBossMode(false);
                            const restored = preBossTempoRef.current;
                            setTempoRate(restored);
                            playerRef.current?.setTempoRate(restored);
                          }
                          setThemeId(id);
                        }}
                        className="pixel-btn flex items-center gap-1.5 px-2 py-1 font-pixel text-[8px]"
                        style={{
                          borderColor: selected ? t.primary : "rgba(156,120,40,0.45)",
                          backgroundColor: selected ? t.pillarBg : "#120E0B",
                          color: selected ? t.primary : "#B8A88A",
                        }}
                      >
                        <span
                          className="h-2 w-2"
                          style={{ backgroundColor: t.primary }}
                        />
                        {t.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setVizMode("bars")}
                    className={`pixel-btn px-2.5 py-1 font-pixel text-[8px] ${
                      vizMode === "bars"
                        ? "border-[#F4C44E] bg-[#3B2A14] text-[#F4C44E]"
                        : "bg-[#120E0B] text-[#B8A88A]"
                    }`}
                  >
                    📊 BARS
                  </button>
                  <button
                    type="button"
                    onClick={() => setVizMode("falling")}
                    className={`pixel-btn px-2.5 py-1 font-pixel text-[8px] ${
                      vizMode === "falling"
                        ? "border-[#5EEAD4] bg-[#12332C] text-[#5EEAD4]"
                        : "bg-[#120E0B] text-[#B8A88A]"
                    }`}
                  >
                    🎼 FALLING
                  </button>
                </div>
              </div>

              {/* Tempo & Volume Sliders */}
              <div className="grid grid-cols-1 gap-4 border-t border-[#9C7828]/30 pt-3 sm:grid-cols-2">
                <label className="flex items-center justify-between gap-3 text-xs text-[#B8A88A]">
                  <span className="shrink-0">
                    TEMPO{" "}
                    <strong className="text-[#5EEAD4]">
                      {tempoRate.toFixed(2)}×
                    </strong>
                  </span>
                  <input
                    type="range"
                    min={0.5}
                    max={1.5}
                    step={0.05}
                    value={tempoRate}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setTempoRate(v);
                      playerRef.current?.setTempoRate(v);
                    }}
                    className="w-40 accent-[#5EEAD4] sm:w-48"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 text-xs text-[#B8A88A]">
                  <span className="shrink-0">
                    VOLUME{" "}
                    <strong className="text-[#5EEAD4]">
                      {Math.round(volume * 100)}%
                    </strong>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volume}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setVolume(v);
                      playerRef.current?.setVolume(v);
                    }}
                    className="w-40 accent-[#5EEAD4] sm:w-48"
                  />
                </label>
              </div>
            </div>
          )}
        </section>

        {/* Quick Picks + Catalog Browser (only when awake & not admiring room) */}
        {showFullUi && (
          <div
            className={`space-y-5 transition-all duration-1000 delay-150 ${
              uiVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
            }`}
          >
            {quickPicks.length > 0 && (
              <section className="space-y-2">
                <h3 className="font-pixel text-[10px] text-[#B8A88A]">
                  LEFT ON THE WORKBENCH
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {quickPicks.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => void loadAndPlay(s)}
                      className={`pixel-btn p-2.5 text-left backdrop-blur-[2px] ${
                        selectedScore?.id === s.id
                          ? "border-[#5EEAD4] bg-[#132E28]/90"
                          : "bg-[#16110D]/85"
                      }`}
                    >
                      <div className="truncate text-xs font-semibold text-[#F4C44E]">
                        {s.title}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-[#B8A88A]">
                        {s.composer}
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className="pixel-panel bg-[#13110E]/88 p-4 space-y-3 backdrop-blur-[2px]">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Rummage through archival rolls (Bach, Nocturne, Guitar, Ragtime)..."
                  className="flex-1 min-w-[220px] border-2 border-[#9C7828]/60 bg-[#0A0C0B]/90 px-3 py-2 text-xs text-[#F5EBD6] placeholder:text-[#B8A88A]/60 focus:border-[#5EEAD4] focus:outline-none"
                />
                <span className="text-xs text-[#B8A88A]">
                  {catalogLoading
                    ? "Loading..."
                    : `${filteredScores.length.toLocaleString()} rolls`}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {STYLE_FILTERS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStyleFilter(st)}
                    className={`border px-2 py-1 text-[11px] transition ${
                      styleFilter === st
                        ? "border-[#5EEAD4] bg-[#12332C] text-[#5EEAD4]"
                        : "border-[#9C7828]/40 bg-[#0A0C0B]/80 text-[#B8A88A] hover:border-[#9C7828]"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <div className="max-h-[340px] divide-y divide-[#9C7828]/20 overflow-y-auto border border-[#9C7828]/30 bg-[#0A0C0B]/75">
                {filteredScores.slice(0, 120).map((s) => {
                  const active = selectedScore?.id === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => void loadAndPlay(s)}
                      className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs transition hover:bg-[#1C2623]/75 ${
                        active ? "bg-[#12332C]/85 text-[#5EEAD4]" : ""
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">
                          {active ? "▶ " : ""}
                          {s.title}
                          {s.opus ? (
                            <span className="ml-1.5 text-[11px] text-[#B8A88A]">
                              ({s.opus})
                            </span>
                          ) : null}
                        </div>
                        <div className="truncate text-[11px] text-[#B8A88A]">
                          {s.composer} • {s.instrument}
                        </div>
                      </div>
                      <span className="shrink-0 rounded border border-[#9C7828]/40 px-1.5 py-0.5 text-[10px] text-[#B8A88A]">
                        {s.style}
                      </span>
                    </button>
                  );
                })}
                {!catalogLoading && filteredScores.length === 0 && (
                  <div className="p-6 text-center text-xs text-[#B8A88A]">
                    No rolls matched your search.
                  </div>
                )}
                {filteredScores.length > 120 && (
                  <div className="p-2 text-center text-[11px] text-[#B8A88A]">
                    Showing first 120 of {filteredScores.length.toLocaleString()} matches — refine search to narrow down.
                  </div>
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
