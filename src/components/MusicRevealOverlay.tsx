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

      {/* Levitating Illuminated 8-Bit Sheet-Music Document */}
      <div className="animate-tome-levitate relative z-10 flex flex-col items-center">
        <div className="relative flex h-64 w-52 flex-col justify-between overflow-hidden border-4 border-[#F4C44E] bg-[#FAF0D7] p-5 shadow-[0_0_55px_rgba(244,196,78,0.75),0_18px_45px_rgba(0,0,0,0.9)]">
          {/* Folded top-right parchment corner */}
          <div
            className="absolute right-0 top-0 h-8 w-8 border-b-2 border-l-2 border-[#9C7828] bg-[#E5D3A8]"
            style={{
              clipPath: "polygon(0 0, 100% 100%, 0 100%)",
            }}
          />

          {/* Top title rules */}
          <div className="flex flex-col items-center gap-1 pt-1">
            <div className="h-[3px] w-24 bg-[#2A1B12]" />
            <div className="h-[2px] w-14 bg-[#9C7828]" />
          </div>

          {/* Center bold music note emblem over crisp musical staves */}
          <div className="relative my-2 flex flex-col gap-3">
            {[0, 1, 2].map((stave) => (
              <div key={stave} className="space-y-[4px]">
                <div className="h-[1.5px] w-full bg-[#3B2618]/55" />
                <div className="h-[1.5px] w-full bg-[#3B2618]/55" />
                <div className="h-[1.5px] w-full bg-[#3B2618]/55" />
                <div className="h-[1.5px] w-full bg-[#3B2618]/55" />
                <div className="h-[1.5px] w-full bg-[#3B2618]/55" />
              </div>
            ))}

            {/* Prominent Music Note Seal */}
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#9C7828] bg-[#FFF8E2]/95 shadow-[0_0_24px_rgba(244,196,78,0.65)]">
                <span className="font-mono text-4xl font-bold text-[#2A1B12]">
                  ♫
                </span>
              </div>
            </div>
          </div>

          {/* Bottom opus seal */}
          <div className="flex items-center justify-between border-t border-[#9C7828]/60 pt-2 font-mono text-[9px] font-bold text-[#472E1E]">
            <span>𝄞 SCORE</span>
            <span>{score.opus || "MUTOPIA"}</span>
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
