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
  setCollapsed: (collapsed: boolean) => void;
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

export function AudioPlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentTrack, setCurrentTrack] = useState<AudioTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [collapsed, setCollapsed] = useState(false);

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
        void el.play().catch(() => {
          setError("Tap play to start audio.");
        });
      } else {
        el.pause();
      }
      return;
    }

    setError(null);
    setLoading(true);
    setCurrentTime(0);
    setDuration(0);
    setCurrentTrack(track);
    setCollapsed(false);

    el.src = track.src;
    el.load();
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
      setCollapsed,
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
        ref={audioRef}
        preload="none"
        onPlay={() => {
          setIsPlaying(true);
          setLoading(false);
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

              {/* Collapse to puck & Close */}
              <div className="flex shrink-0 items-center gap-1">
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
