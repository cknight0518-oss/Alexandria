"use client";

import Image from "next/image";
import { useEffect } from "react";
import { audioEngine } from "@/lib/audio-engine";
import { getCoverProxyUrl } from "@/lib/catalog-utils";
import type { CatalogBook } from "@/types/catalog";

interface TomeRevealOverlayProps {
  book: CatalogBook | null;
  onComplete: (book: CatalogBook) => void;
}

const SPARKLES: Array<{ x: string; y: string; delay: string; size: number }> = [
  { x: "-135px", y: "-125px", delay: "0ms", size: 12 },
  { x: "140px", y: "-115px", delay: "40ms", size: 10 },
  { x: "-165px", y: "-20px", delay: "70ms", size: 14 },
  { x: "170px", y: "-10px", delay: "50ms", size: 12 },
  { x: "-125px", y: "130px", delay: "90ms", size: 10 },
  { x: "135px", y: "120px", delay: "60ms", size: 14 },
  { x: "0px", y: "-175px", delay: "20ms", size: 14 },
  { x: "0px", y: "165px", delay: "100ms", size: 10 },
  { x: "-85px", y: "-160px", delay: "130ms", size: 8 },
  { x: "90px", y: "-155px", delay: "110ms", size: 8 },
  { x: "-175px", y: "65px", delay: "150ms", size: 10 },
  { x: "180px", y: "70px", delay: "120ms", size: 8 },
  { x: "-55px", y: "160px", delay: "140ms", size: 12 },
  { x: "60px", y: "155px", delay: "160ms", size: 10 },
  { x: "-155px", y: "-80px", delay: "180ms", size: 8 },
  { x: "160px", y: "-75px", delay: "170ms", size: 10 },
];

export function TomeRevealOverlay({
  book,
  onComplete,
}: TomeRevealOverlayProps) {
  useEffect(() => {
    if (!book) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    audioEngine.playFanfare();

    if (prefersReduced) {
      onComplete(book);
      return;
    }

    const timer = setTimeout(() => {
      onComplete(book);
    }, 3150);

    return () => clearTimeout(timer);
  }, [book, onComplete]);

  if (!book) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#060302]/94 p-6 backdrop-blur-xs"
      onClick={() => onComplete(book)}
      role="dialog"
      aria-modal="true"
      aria-label="Legendary Surprise Me Tome Reveal"
    >
      {/* Blinding golden legendary chest burst flash */}
      <div
        aria-hidden="true"
        className="animate-legendary-flash pointer-events-none fixed inset-0 z-30 bg-[radial-gradient(circle,rgba(255,248,204,1)_0%,rgba(244,196,78,0.85)_42%,rgba(156,120,40,0.35)_100%)]"
      />

      {/* Rotating 12-ray golden god-rays sunburst */}
      <div
        aria-hidden="true"
        className="animate-sunburst pointer-events-none absolute h-[640px] w-[640px] rounded-full blur-[2px]"
        style={{
          background:
            "repeating-conic-gradient(from 0deg, rgba(244,196,78,0.55) 0deg 12deg, transparent 12deg 30deg)",
          maskImage:
            "radial-gradient(circle, rgba(0,0,0,1) 0%, rgba(0,0,0,0.75) 45%, transparent 72%)",
          WebkitMaskImage:
            "radial-gradient(circle, rgba(0,0,0,1) 0%, rgba(0,0,0,0.75) 45%, transparent 72%)",
        }}
      />

      {/* Expanding golden shockwave rings */}
      <div
        aria-hidden="true"
        className="animate-shockwave pointer-events-none absolute h-48 w-48 rounded-full border-4 border-[#FFF3B0] shadow-[0_0_40px_#F4C44E]"
      />
      <div
        aria-hidden="true"
        className="animate-shockwave pointer-events-none absolute h-48 w-48 rounded-full border-2 border-[#F4C44E]"
        style={{ animationDelay: "160ms" }}
      />

      {/* Center stage: sparkles + 3D Left-Hinged Legendary Tome */}
      <div className="pointer-events-none relative z-20 flex items-center justify-center">
        {SPARKLES.map((sp, i) => (
          <span
            key={i}
            className="animate-sparkle absolute bg-[#FFF3B0] shadow-[0_0_14px_#F4C44E]"
            style={
              {
                width: `${sp.size}px`,
                height: `${sp.size}px`,
                "--sx": sp.x,
                "--sy": sp.y,
                animationDelay: sp.delay,
              } as React.CSSProperties
            }
          />
        ))}

        <div className="tome-scene animate-tome-levitate relative h-72 w-48 sm:h-80 sm:w-52">
          {/* Glowing golden aura behind tome */}
          <div className="absolute -inset-6 rounded-full bg-[#F4C44E]/45 blur-2xl" />

          {/* Interior parchment & radiant revealed cover */}
          <div className="absolute inset-0 overflow-hidden border-[4px] border-[#F4C44E] bg-[#F5EBD6] p-2 shadow-[0_0_55px_rgba(244,196,78,0.85),0_22px_50px_rgba(0,0,0,0.9)]">
            <div className="relative h-full w-full overflow-hidden border border-[#9C7828]/60">
              <Image
                src={getCoverProxyUrl(book.coverUrl)}
                alt={book.title}
                fill
                unoptimized
                sizes="208px"
                className="object-cover"
              />
            </div>
          </div>

          {/* Left-hinged heavy gold-ribbed cover swinging wide open right-to-left */}
          <div className="animate-tome-cover absolute inset-0 border-[4px] border-[#F4C44E] bg-gradient-to-br from-[#6B1D1B] via-[#4A1412] to-[#2B0B0A] shadow-[inset_8px_0_0_#260908,0_0_30px_rgba(244,196,78,0.5)]">
            {/* Gold spine ribs on left hinge */}
            <div className="absolute inset-y-0 left-0 flex w-5 flex-col justify-evenly bg-[#260908] px-0.5">
              <span className="h-1.5 w-full bg-[#F4C44E]" />
              <span className="h-1.5 w-full bg-[#F4C44E]" />
              <span className="h-1.5 w-full bg-[#F4C44E]" />
              <span className="h-1.5 w-full bg-[#F4C44E]" />
              <span className="h-1.5 w-full bg-[#F4C44E]" />
            </div>

            {/* Ornate corner brackets */}
            <div className="absolute right-2 top-2 h-4 w-4 border-r-2 border-t-2 border-[#F4C44E]" />
            <div className="absolute bottom-2 right-2 h-4 w-4 border-b-2 border-r-2 border-[#F4C44E]" />

            {/* Embossed gold crest */}
            <div className="flex h-full flex-col items-center justify-center pl-5 pr-2 text-center">
              <div className="border-2 border-[#F4C44E] bg-[#260908]/60 px-3 py-5 shadow-[0_0_16px_rgba(244,196,78,0.35)]">
                <p className="font-pixel text-[9px] text-[#FFF3B0]">
                  ★ LEGENDARY ★
                </p>
                <p className="mt-2 font-pixel text-[10px] text-[#F4C44E]">
                  ALEXANDRIA
                </p>
                <p className="mt-2 font-pixel text-[8px] text-[#F5EBD6]/80">
                  SECRET TOME
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Legendary discovery banner + revealed title */}
      <div className="animate-legendary-banner relative z-20 mt-8 max-w-md text-center">
        <p className="font-pixel text-[10px] tracking-widest text-[#FFF3B0] drop-shadow-[0_0_12px_rgba(244,196,78,0.95)] sm:text-xs">
          ★ LEGENDARY TOME DISCOVERED ★
        </p>
        <p className="mt-2 font-pixel text-xs text-[#F4C44E] sm:text-sm">
          {book.title}
        </p>
        <p className="mt-1 text-xs text-[#F5EBD6]/90">{book.author}</p>
      </div>

      <button
        type="button"
        onClick={() => onComplete(book)}
        className="relative z-20 mt-6 border border-[#9C7828] bg-[#18110D]/90 px-3.5 py-1.5 font-pixel text-[9px] text-[#B8A88A] hover:border-[#F4C44E] hover:text-[#F5EBD6]"
      >
        TAP ANYWHERE TO SKIP
      </button>
    </div>
  );
}
