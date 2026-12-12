"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { audioEngine } from "@/lib/audio-engine";
import type { MutopiaScore } from "@/types/music";

interface MusicRevealOverlayProps {
  score: MutopiaScore | null;
  onComplete: (score: MutopiaScore) => void;
}

const NOTE_BURSTS: Array<{ x: number; y: number; delay: number; sym: string }> = [
  { x: -135, y: -85, delay: 0, sym: "♪" },
  { x: 140, y: -80, delay: 40, sym: "♫" },
  { x: -155, y: 18, delay: 80, sym: "♫" },
  { x: 155, y: 22, delay: 60, sym: "♪" },
  { x: -115, y: 108, delay: 110, sym: "♪" },
  { x: 118, y: 104, delay: 90, sym: "♫" },
  { x: 0, y: -135, delay: 30, sym: "𝄞" },
  { x: 0, y: 128, delay: 120, sym: "♪" },
];

export function MusicRevealOverlay({
  score,
  onComplete,
}: MusicRevealOverlayProps) {
  useEffect(() => {
    if (!score) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      onComplete(score);
      return;
    }

    audioEngine.playFanfare();
    const timer = setTimeout(() => {
      onComplete(score);
    }, 2500);

    return () => clearTimeout(timer);
  }, [score, onComplete]);

  if (!score || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center overflow-hidden bg-black/82 p-6 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Discovering ${score.title}`}
      onClick={() => onComplete(score)}
    >
      {/* Golden flash */}
      <div
        className="animate-legendary-flash pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 48%, rgba(255,248,205,0.92) 0%, rgba(244,196,78,0.45) 40%, transparent 72%)",
        }}
      />

      {/* Spinning golden sunburst */}
      <div
        className="animate-sunburst pointer-events-none absolute h-[400px] w-[400px] rounded-full"
        style={{
          background:
            "repeating-conic-gradient(from 0deg, rgba(244,196,78,0.28) 0deg 14deg, transparent 14deg 30deg)",
        }}
      />

      {/* Bursting musical notes */}
      {NOTE_BURSTS.map((n, i) => (
        <span
          key={i}
          className="animate-sparkle pointer-events-none absolute font-mono text-lg text-[#FFF3B0]"
          style={
            {
              "--sx": `${n.x}px`,
              "--sy": `${n.y}px`,
              animationDelay: `${n.delay}ms`,
            } as React.CSSProperties
          }
        >
          {n.sym}
        </span>
      ))}

      {/* Levitating Golden 78rpm Record + Parchment Score Emblem */}
      <div className="animate-tome-levitate relative z-10 flex flex-col items-center">
        <div
          className="relative flex h-56 w-56 items-center justify-center rounded-full border-4 border-[#F4C44E] shadow-[0_0_55px_rgba(244,196,78,0.7),0_18px_45px_rgba(0,0,0,0.9)]"
          style={{
            background:
              "radial-gradient(circle, #181818 0%, #262626 32%, #141414 48%, #2A2A2A 68%, #101010 100%)",
          }}
        >
          {/* Groove rings */}
          <div className="absolute inset-4 rounded-full border border-[#F4C44E]/25" />
          <div className="absolute inset-9 rounded-full border border-[#F4C44E]/25" />
          {/* Golden center label */}
          <div className="flex h-20 w-20 flex-col items-center justify-center rounded-full border-2 border-[#FFF3B0] bg-[#9C7828] shadow-[inset_0_0_12px_rgba(0,0,0,0.45)]">
            <span className="font-mono text-2xl text-[#120D0A]">𝄞</span>
            <div className="mt-1 h-2.5 w-2.5 rounded-full bg-[#120D0A]" />
          </div>
        </div>

        <div className="animate-legendary-banner mt-5 max-w-md border-2 border-[#F4C44E] bg-[#121B14]/95 px-5 py-3 text-center shadow-[0_0_24px_rgba(244,196,78,0.45)]">
          <p className="font-pixel text-[9px] tracking-wider text-[#F4C44E]">
            ✦ CONSERVATORY DISCOVERY ✦
          </p>
          <p className="mt-1.5 line-clamp-1 text-sm font-semibold text-[#F5EBD6]">
            {score.title}
          </p>
          <p className="mt-0.5 line-clamp-1 text-xs text-[#B8A88A]">
            {score.composer} · {score.instrument}
          </p>
        </div>
      </div>

      <p className="fixed bottom-6 font-pixel text-[8px] text-[#B8A88A]/80">
        TAP ANYWHERE TO SKIP
      </p>
    </div>,
    document.body
  );
}
