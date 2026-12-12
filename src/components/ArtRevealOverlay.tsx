"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { audioEngine } from "@/lib/audio-engine";
import type { ArtworkItem } from "@/types/art";

interface ArtRevealOverlayProps {
  artwork: ArtworkItem | null;
  onComplete: (artwork: ArtworkItem) => void;
}

const SPARKLES: Array<{ x: number; y: number; delay: number; size: number }> = [
  { x: -130, y: -90, delay: 0, size: 8 },
  { x: 135, y: -85, delay: 40, size: 9 },
  { x: -155, y: 12, delay: 80, size: 7 },
  { x: 160, y: 18, delay: 60, size: 8 },
  { x: -110, y: 105, delay: 110, size: 9 },
  { x: 118, y: 102, delay: 90, size: 7 },
  { x: 0, y: -135, delay: 30, size: 10 },
  { x: 0, y: 130, delay: 120, size: 8 },
];

export function ArtRevealOverlay({
  artwork,
  onComplete,
}: ArtRevealOverlayProps) {
  useEffect(() => {
    if (!artwork) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      onComplete(artwork);
      return;
    }

    audioEngine.playFanfare();
    const timer = setTimeout(() => {
      onComplete(artwork);
    }, 2600);

    return () => clearTimeout(timer);
  }, [artwork, onComplete]);

  if (!artwork || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center overflow-hidden bg-black/82 p-6 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Unveiling ${artwork.title}`}
      onClick={() => onComplete(artwork)}
    >
      {/* Golden light flash */}
      <div
        className="animate-legendary-flash pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 48%, rgba(255,248,205,0.92) 0%, rgba(244,196,78,0.45) 40%, transparent 72%)",
        }}
      />

      {/* Spinning golden sunburst behind the canvas */}
      <div
        className="animate-sunburst pointer-events-none absolute h-[420px] w-[420px] rounded-full"
        style={{
          background:
            "repeating-conic-gradient(from 0deg, rgba(244,196,78,0.28) 0deg 14deg, transparent 14deg 30deg)",
        }}
      />

      {/* Sparkle burst */}
      {SPARKLES.map((sp, i) => (
        <span
          key={i}
          className="animate-sparkle pointer-events-none absolute bg-[#FFF3B0]"
          style={
            {
              width: `${sp.size}px`,
              height: `${sp.size}px`,
              "--sx": `${sp.x}px`,
              "--sy": `${sp.y}px`,
              animationDelay: `${sp.delay}ms`,
            } as React.CSSProperties
          }
        />
      ))}

      {/* Ornate Gold Frame with Parting Crimson Velvet Curtains */}
      <div className="animate-tome-levitate relative z-10 flex flex-col items-center">
        <div className="relative h-64 w-72 overflow-hidden border-[8px] border-[#D4A43A] bg-[#16070B] shadow-[0_0_55px_rgba(244,196,78,0.65),0_20px_50px_rgba(0,0,0,0.9)] sm:h-72 sm:w-88">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={artwork.thumbUrl}
            alt={artwork.title}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />

          {/* Left Velvet Curtain parting left */}
          <div
            className="animate-curtain-left absolute inset-y-0 left-0 w-1/2 border-r-2 border-[#F4C44E]/75"
            style={{
              background:
                "repeating-linear-gradient(90deg, #5C1120 0px, #7A182B 14px, #4A0C18 28px)",
            }}
          />
          {/* Right Velvet Curtain parting right */}
          <div
            className="animate-curtain-right absolute inset-y-0 right-0 w-1/2 border-l-2 border-[#F4C44E]/75"
            style={{
              background:
                "repeating-linear-gradient(90deg, #4A0C18 0px, #7A182B 14px, #5C1120 28px)",
            }}
          />
        </div>

        {/* Banner */}
        <div className="animate-legendary-banner mt-5 max-w-md border-2 border-[#F4C44E] bg-[#16070B]/95 px-5 py-3 text-center shadow-[0_0_24px_rgba(244,196,78,0.45)]">
          <p className="font-pixel text-[9px] tracking-wider text-[#F4C44E]">
            ✦ MASTERPIECE UNVEILED ✦
          </p>
          <p className="mt-1.5 line-clamp-1 text-sm font-semibold text-[#F5EBD6]">
            {artwork.title}
          </p>
          <p className="mt-0.5 line-clamp-1 text-xs text-[#B8A88A]">
            {artwork.artist}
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
