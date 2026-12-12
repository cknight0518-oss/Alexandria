"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { audioEngine } from "@/lib/audio-engine";

export interface AudioTrack {
  id: string;
  title: string;
  subtitle: string;
  src: string;
  kind: "audiobook" | "music";
  onJumpToItem?: () => void;
}

interface AudioPlayerContextValue {
  currentTrack: AudioTrack | null;
  isPlaying: boolean;
  loading: boolean;
  error: string | null;
  currentTime: number;
  duration: number;
  collapsed: boolean;
  deHiss: boolean;
  deHissSupported: boolean;
  setCollapsed: (collapsed: boolean) => void;
  toggleDeHiss: () => void;
  playTrack: (track: AudioTrack) => void;
  togglePlay: () => void;
  seek: (seconds: number) => void;
  stop: () => void;
}

const AudioPlayerContext = createContext<AudioPlayerContextValue | null>(null);

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const whole = Math.floor(sec);
  const mins = Math.floor(whole / 60);
  const rem = whole % 60;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

interface FilterGraph {
  ctx: AudioContext;
  source: MediaElementAudioSourceNode;
  dryGain: GainNode;
  wetGain: GainNode;
}

export function AudioPlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const filterGraphRef = useRef<FilterGraph | null>(null);
  const corsFallbackTriedRef = useRef(false);
  const pendingFallbackSrcRef = useRef<string | null>(null);

  const [audioKey, setAudioKey] = useState(0);
  const [corsEnabled, setCorsEnabled] = useState(true);
  const [currentTrack, setCurrentTrack] = useState<AudioTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [deHiss, setDeHiss] = useState(false);
  const [deHissSupported, setDeHissSupported] = useState(true);

  const teardownFilterGraph = useCallback(() => {
    const graph = filterGraphRef.current;
    filterGraphRef.current = null;
    if (graph) {
      void graph.ctx.close().catch(() => {});
    }
  }, []);

  const ensureFilterGraph = useCallback((): FilterGraph | null => {
    if (filterGraphRef.current) return filterGraphRef.current;
    const el = audioRef.current;
    if (!el || typeof window === "undefined") return null;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(el);

      // Dry path (original unmodified signal)
      const dryGain = ctx.createGain();
      dryGain.gain.value = 1;
      source.connect(dryGain);
      dryGain.connect(ctx.destination);

      // Wet path (de-hiss: 110 Hz rumble high-pass + cascaded 2.8 kHz low-pass for 24 dB/oct roll-off)
      const highpass = ctx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.value = 110;
      highpass.Q.value = 0.707;

      const lowpass1 = ctx.createBiquadFilter();
      lowpass1.type = "lowpass";
      lowpass1.frequency.value = 2800;
      lowpass1.Q.value = 0.707;

      const lowpass2 = ctx.createBiquadFilter();
      lowpass2.type = "lowpass";
      lowpass2.frequency.value = 2800;
      lowpass2.Q.value = 0.707;

      const wetGain = ctx.createGain();
      wetGain.gain.value = 0;

      source.connect(highpass);
      highpass.connect(lowpass1);
      lowpass1.connect(lowpass2);
      lowpass2.connect(wetGain);
      wetGain.connect(ctx.destination);

      const graph: FilterGraph = { ctx, source, dryGain, wetGain };
      filterGraphRef.current = graph;
      return graph;
    } catch {
      return null;
    }
  }, []);

  const applyFilterMix = useCallback((active: boolean) => {
    const graph = filterGraphRef.current;
    if (!graph) return;
    const { ctx, dryGain, wetGain } = graph;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const ramp = 0.04;
    dryGain.gain.cancelScheduledValues(now);
    wetGain.gain.cancelScheduledValues(now);
    dryGain.gain.setValueAtTime(dryGain.gain.value, now);
    wetGain.gain.setValueAtTime(wetGain.gain.value, now);
    dryGain.gain.linearRampToValueAtTime(active ? 0 : 1, now + ramp);
    wetGain.gain.linearRampToValueAtTime(active ? 1 : 0, now + ramp);
  }, []);

  // Clean up Web Audio context on unmount
  useEffect(() => {
    return () => {
      teardownFilterGraph();
    };
  }, [teardownFilterGraph]);

  // Keep filter wet/dry mix synced with deHiss toggle and track kind
  useEffect(() => {
    const shouldFilter =
      deHiss && deHissSupported && corsEnabled && currentTrack?.kind === "music";
    if (shouldFilter) {
      const graph = ensureFilterGraph();
      if (graph) {
        applyFilterMix(true);
      }
    } else if (filterGraphRef.current) {
      applyFilterMix(false);
    }
  }, [
    deHiss,
    deHissSupported,
    corsEnabled,
    currentTrack?.kind,
    ensureFilterGraph,
    applyFilterMix,
  ]);

  // If CORS fallback remounted a fresh <audio> element, start the pending track without CORS
  useEffect(() => {
    const src = pendingFallbackSrcRef.current;
    const el = audioRef.current;
    if (!src || !el) return;
    pendingFallbackSrcRef.current = null;
    el.removeAttribute("crossorigin");
    el.src = src;
    el.load();
    void el.play().catch(() => {
      setLoading(false);
      setIsPlaying(false);
      setError("Could not start playback. Tap play or check your connection.");
    });
  }, [audioKey]);

  const toggleDeHiss = useCallback(() => {
    if (!deHissSupported || !corsEnabled) return;
    setDeHiss((prev) => {
      const next = !prev;
      if (next && currentTrack?.kind === "music") {
        const graph = ensureFilterGraph();
        if (graph && graph.ctx.state === "suspended") {
          void graph.ctx.resume().catch(() => {});
        }
      }
      return next;
    });
  }, [deHissSupported, corsEnabled, currentTrack?.kind, ensureFilterGraph]);

  // Hand off ambience whenever external track playback state changes
  useEffect(() => {
    audioEngine.setExternalPlaybackActive(isPlaying);
    return () => {
      audioEngine.setExternalPlaybackActive(false);
    };
  }, [isPlaying]);

  const stop = useCallback(() => {
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.removeAttribute("src");
      el.load();
    }
    pendingFallbackSrcRef.current = null;
    setCurrentTrack(null);
    setIsPlaying(false);
    setLoading(false);
    setError(null);
    setCurrentTime(0);
    setDuration(0);
    setCollapsed(false);
  }, []);

  const playTrack = useCallback((track: AudioTrack) => {
    const el = audioRef.current;
    if (!el) return;

    // If same track is already loaded, just toggle play/pause
    if (currentTrack?.id === track.id && el.src) {
      if (el.paused) {
        if (filterGraphRef.current?.ctx.state === "suspended") {
          void filterGraphRef.current.ctx.resume().catch(() => {});
        }
        void el.play().catch(() => {
          setError("Tap play to start audio.");
        });
      } else {
        el.pause();
      }
      return;
    }

    corsFallbackTriedRef.current = false;
    pendingFallbackSrcRef.current = null;
    setCorsEnabled(true);
    setDeHissSupported(true);
    setError(null);
    setLoading(true);
    setCurrentTime(0);
    setDuration(0);
    setCurrentTrack(track);
    setCollapsed(false);

    el.crossOrigin = "anonymous";
    el.src = track.src;
    el.load();
    if (filterGraphRef.current?.ctx.state === "suspended") {
      void filterGraphRef.current.ctx.resume().catch(() => {});
    }
    void el.play().catch(() => {
      setLoading(false);
      setIsPlaying(false);
      setError("Could not start playback. Tap play or check your connection.");
    });
  }, [currentTrack?.id]);

  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el || !currentTrack) return;
    if (el.paused) {
      setError(null);
      if (filterGraphRef.current?.ctx.state === "suspended") {
        void filterGraphRef.current.ctx.resume().catch(() => {});
      }
      void el.play().catch(() => {
        setError("Playback blocked. Tap play again.");
      });
    } else {
      el.pause();
    }
  }, [currentTrack]);

  const seek = useCallback((seconds: number) => {
    const el = audioRef.current;
    if (!el || !Number.isFinite(seconds)) return;
    el.currentTime = Math.max(0, Math.min(seconds, el.duration || seconds));
    setCurrentTime(el.currentTime);
  }, []);

  const value = useMemo<AudioPlayerContextValue>(
    () => ({
      currentTrack,
      isPlaying,
      loading,
      error,
      currentTime,
      duration,
      collapsed,
      deHiss,
      deHissSupported,
      setCollapsed,
      toggleDeHiss,
      playTrack,
      togglePlay,
      seek,
      stop,
    }),
    [
      currentTrack,
      isPlaying,
      loading,
      error,
      currentTime,
      duration,
      collapsed,
      deHiss,
      deHissSupported,
      toggleDeHiss,
      playTrack,
      togglePlay,
      seek,
      stop,
    ]
  );

  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <AudioPlayerContext.Provider value={value}>
      {children}

      {/* Single persistent HTML5 audio element */}
      <audio
        key={audioKey}
        ref={audioRef}
        crossOrigin={corsEnabled ? "anonymous" : undefined}
        preload="none"
        onPlay={() => {
          setIsPlaying(true);
          setLoading(false);
          if (filterGraphRef.current?.ctx.state === "suspended") {
            void filterGraphRef.current.ctx.resume().catch(() => {});
          }
        }}
        onPause={() => setIsPlaying(false)}
        onWaiting={() => setLoading(true)}
        onCanPlay={() => setLoading(false)}
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration || 0);
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime || 0);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        onError={() => {
          const el = audioRef.current;
          // If CORS blocked an external stream, fall back seamlessly to unfiltered playback
          if (
            currentTrack &&
            el &&
            corsEnabled &&
            !corsFallbackTriedRef.current
          ) {
            corsFallbackTriedRef.current = true;
            setDeHissSupported(false);
            setCorsEnabled(false);
            if (filterGraphRef.current) {
              // Audio element is already bound to Web Audio; mount a fresh unbound element
              teardownFilterGraph();
              pendingFallbackSrcRef.current = currentTrack.src;
              setAudioKey((k) => k + 1);
            } else {
              el.removeAttribute("crossorigin");
              el.src = currentTrack.src;
              el.load();
              void el.play().catch(() => {
                setLoading(false);
                setIsPlaying(false);
                setError("Audio stream unavailable.");
              });
            }
            return;
          }
          setLoading(false);
          setIsPlaying(false);
          setError("Audio stream unavailable.");
        }}
      />

      {/* Persistent 8-bit Mini-Player (zero footprint when idle) */}
      {currentTrack &&
        (collapsed ? (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-label={`Expand audio player: ${currentTrack.title}`}
            title={`${currentTrack.title} — click to expand`}
            className={`fixed right-4 bottom-4 z-50 flex h-11 w-11 items-center justify-center border-2 border-[#F4C44E] bg-[#18110D]/95 font-pixel text-sm text-[#F4C44E] shadow-[0_0_16px_rgba(244,196,78,0.45)] transition-transform hover:scale-105 ${
              isPlaying ? "animate-pulse" : ""
            }`}
          >
            ♪
          </button>
        ) : (
          <div className="fixed right-3 bottom-3 left-3 z-50 mx-auto max-w-xl border-2 border-[#9C7828] bg-[#18110D]/95 px-3 py-2 shadow-[0_6px_28px_rgba(0,0,0,0.85)] backdrop-blur-xs">
            <div className="flex items-center gap-2.5">
              {/* Play / Pause */}
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? "Pause" : "Play"}
                className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#F4C44E] bg-[#2A1B12] font-pixel text-[10px] text-[#F4C44E] hover:bg-[#472E1E]"
              >
                {loading ? "…" : isPlaying ? "❚❚" : "▶"}
              </button>

              {/* Title + Scrub Bar */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => currentTrack.onJumpToItem?.()}
                    disabled={!currentTrack.onJumpToItem}
                    className={`truncate text-left font-pixel text-[8px] text-[#F5EBD6] ${
                      currentTrack.onJumpToItem
                        ? "hover:text-[#F4C44E] cursor-pointer"
                        : "cursor-default"
                    }`}
                    title={currentTrack.title}
                  >
                    {currentTrack.kind === "audiobook" ? "🎧 " : "♪ "}
                    {currentTrack.title}
                  </button>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#B8A88A]">
                    {formatClock(currentTime)} / {formatClock(duration)}
                  </span>
                </div>

                {error ? (
                  <p className="mt-1 truncate text-[10px] text-[#E68A8A]">
                    {error}
                  </p>
                ) : (
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={duration || 1}
                      step={1}
                      value={Math.min(currentTime, duration || 1)}
                      onChange={(e) => seek(Number(e.target.value))}
                      aria-label="Seek audio position"
                      className="h-1.5 w-full cursor-pointer accent-[#F4C44E]"
                      style={{
                        background: `linear-gradient(to right, #F4C44E ${progressPct}%, #472E1E ${progressPct}%)`,
                      }}
                    />
                  </div>
                )}
              </div>

              {/* De-Hiss (music), Collapse to puck & Close */}
              <div className="flex shrink-0 items-center gap-1">
                {currentTrack.kind === "music" && deHissSupported && corsEnabled && (
                  <button
                    type="button"
                    onClick={toggleDeHiss}
                    aria-pressed={deHiss}
                    aria-label={
                      deHiss ? "Disable de-hiss filter" : "Enable de-hiss filter"
                    }
                    title={
                      deHiss
                        ? "De-hiss ON (110 Hz–2.8 kHz bandpass) — click to disable"
                        : "De-hiss OFF — cuts 78rpm surface hiss & rumble"
                    }
                    className={`flex h-7 items-center justify-center border px-1.5 font-pixel text-[7px] tracking-tight transition-colors ${
                      deHiss
                        ? "border-[#F4C44E] bg-[#3B2B14] text-[#F4C44E] shadow-[0_0_10px_rgba(244,196,78,0.35)]"
                        : "border-[#472E1E] bg-[#2A1B12] text-[#B8A88A] hover:border-[#F4C44E] hover:text-[#F4C44E]"
                    }`}
                  >
                    {deHiss ? "✦ DE-HISS" : "DE-HISS"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  aria-label="Minimize audio player"
                  title="Minimize to corner puck"
                  className="flex h-7 w-7 items-center justify-center border border-[#472E1E] bg-[#2A1B12] font-pixel text-[9px] text-[#B8A88A] hover:border-[#F4C44E] hover:text-[#F4C44E]"
                >
                  —
                </button>
                <button
                  type="button"
                  onClick={stop}
                  aria-label="Stop and close audio player"
                  title="Stop playback"
                  className="flex h-7 w-7 items-center justify-center border border-[#472E1E] bg-[#2A1B12] font-pixel text-[9px] text-[#B8A88A] hover:border-[#9E2A2B] hover:text-[#F5EBD6]"
                >
                  ×
                </button>
              </div>
            </div>
          </div>
        ))}
    </AudioPlayerContext.Provider>
  );
}

export function useAudioPlayer(): AudioPlayerContextValue {
  const ctx = useContext(AudioPlayerContext);
  if (!ctx) {
    throw new Error("useAudioPlayer must be used within an AudioPlayerProvider");
  }
  return ctx;
}
