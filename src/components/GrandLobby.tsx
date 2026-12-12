"use client";

import { useState } from "react";
import { audioEngine } from "@/lib/audio-engine";

export type LobbyDestinationWing = "literature" | "art" | "music";

export type LobbyTransitionPhase = {
  mode: "pull_out" | "dive_in";
  wing: LobbyDestinationWing;
};

interface GrandLobbyBackdropProps {
  transitionPhase?: LobbyTransitionPhase | null;
}

const LOBBY_DUST = [
  { left: "12%", top: "24%", dur: "14s", delay: "-2s" },
  { left: "28%", top: "62%", dur: "17s", delay: "-6s" },
  { left: "44%", top: "18%", dur: "13s", delay: "-9s" },
  { left: "61%", top: "70%", dur: "16s", delay: "-4s" },
  { left: "77%", top: "30%", dur: "15s", delay: "-11s" },
  { left: "89%", top: "55%", dur: "18s", delay: "-7s" },
];

/**
 * Full-viewport 8-bit Grand Lobby of Alexandria backdrop:
 * Vaulted stone & marble hall, flickering braziers, and three illuminated archways.
 * When `divingWing` is set, zooms the camera cleanly toward that archway!
 */
export function GrandLobbyBackdrop({
  transitionPhase = null,
}: GrandLobbyBackdropProps) {
  const wing = transitionPhase?.wing;
  const originX =
    wing === "literature" ? "18%" : wing === "music" ? "82%" : "50%";
  const animClass =
    transitionPhase?.mode === "dive_in"
      ? "animate-arch-dive"
      : transitionPhase?.mode === "pull_out"
        ? "animate-arch-pullout"
        : "";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] overflow-hidden bg-[#0E0A0C]"
    >
      <div
        key={transitionPhase ? `${transitionPhase.mode}-${transitionPhase.wing}` : "idle"}
        className={`relative h-full w-full will-change-transform ${animClass}`}
        style={{
          transformOrigin: `${originX} 54%`,
        }}
      >
        {/* Grand Vaulted Marble & Limestone Hall Walls */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, #171014 0%, #241819 52%, #191210 78%, #100B0A 100%)",
          }}
        />

        {/* Classic Stone Masonry Grid */}
        <div
          className="absolute inset-x-0 top-0 bottom-[22%] opacity-25"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(244,196,78,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(244,196,78,0.14) 1px, transparent 1px)",
            backgroundSize: "64px 36px",
          }}
        />

        {/* Grand Checkered Marble Floor Perspective */}
        <div
          className="absolute inset-x-0 bottom-0 h-[24%] border-t-4 border-[#9C7828]/60"
          style={{
            background:
              "repeating-linear-gradient(90deg, #1F1512 0px, #1F1512 44px, #150E0C 44px, #150E0C 88px)",
          }}
        />

        {/* Three Tall Illuminated Background Archways (Left: Reading, Center: Gallery, Right: Conservatory) */}
        <div className="absolute inset-x-0 top-16 bottom-[22%] mx-auto grid max-w-6xl grid-cols-3 gap-6 px-6 opacity-55 sm:gap-10">
          {/* Left Archway — Warm Oak Reading Room Glow */}
          <div
            className="relative overflow-hidden rounded-t-[140px] border-4 border-[#9C7828]/55"
            style={{
              background:
                "radial-gradient(ellipse at 50% 65%, rgba(244,196,78,0.28) 0%, rgba(71,46,30,0.55) 55%, rgba(18,13,10,0.92) 100%)",
            }}
          >
            <div
              className="absolute inset-x-4 bottom-0 top-10 opacity-45"
              style={{
                background:
                  "repeating-linear-gradient(0deg, #472E1E 0px, #472E1E 5px, transparent 5px, transparent 28px)",
              }}
            />
          </div>

          {/* Center Archway — Crimson Velvet Gallery Glow */}
          <div
            className="relative overflow-hidden rounded-t-[140px] border-4 border-[#9C7828]/65"
            style={{
              background:
                "radial-gradient(ellipse at 50% 62%, rgba(244,196,78,0.25) 0%, rgba(92,22,36,0.62) 55%, rgba(24,7,11,0.94) 100%)",
            }}
          >
            <div className="absolute left-1/2 top-1/2 h-24 w-20 -translate-x-1/2 -translate-y-1/2 border-4 border-[#D4A43A]/60 bg-[#2A1B2E]/60" />
          </div>

          {/* Right Archway — Emerald Conservatory Parlor Glow */}
          <div
            className="relative overflow-hidden rounded-t-[140px] border-4 border-[#9C7828]/55"
            style={{
              background:
                "radial-gradient(ellipse at 50% 65%, rgba(244,196,78,0.26) 0%, rgba(26,64,45,0.58) 55%, rgba(12,18,14,0.94) 100%)",
            }}
          >
            <div className="absolute left-1/2 top-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#F4C44E]/55 bg-[#121B14]/70 font-mono text-2xl text-[#F4C44E]/75">
              ♪
            </div>
          </div>
        </div>

        {/* Flickering Floor Braziers */}
        {["left-6", "right-6"].map((side, i) => (
          <div
            key={side}
            className={`absolute bottom-[20%] ${side} hidden sm:block`}
          >
            <div
              className="animate-candle relative flex flex-col items-center"
              style={{ animationDelay: i === 1 ? "0.6s" : "0s" }}
            >
              <div
                className="h-28 w-28 rounded-full"
                style={{
                  background:
                    "radial-gradient(circle, rgba(244,196,78,0.34) 0%, rgba(244,196,78,0.08) 45%, transparent 72%)",
                }}
              />
              <div className="absolute top-6 h-5 w-3 bg-[#FFF3B0]" />
              <div className="absolute top-9 h-3 w-5 bg-[#F4C44E]" />
              <div className="absolute top-12 h-3 w-10 border border-[#9C7828] bg-[#2E1E14]" />
              <div className="absolute top-15 h-10 w-3 bg-[#3E281B]" />
            </div>
          </div>
        ))}

        {/* Vignette */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 50% 44%, rgba(18,13,10,0.18) 0%, rgba(14,10,12,0.72) 76%, rgba(8,5,7,0.92) 100%)",
          }}
        />

        {/* Drifting golden dust */}
        {LOBBY_DUST.map((m, idx) => (
          <span
            key={idx}
            className="animate-dust absolute h-1 w-1 bg-[#F4C44E]/55"
            style={
              {
                left: m.left,
                top: m.top,
                "--dust-duration": m.dur,
                "--dust-delay": m.delay,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}

interface GrandLobbyConsoleProps {
  bookCount: number;
  onEnterWing: (wing: LobbyDestinationWing) => void;
  onGrandSearch: (query: string) => void;
}

export function GrandLobbyConsole({
  bookCount,
  onEnterWing,
  onGrandSearch,
}: GrandLobbyConsoleProps) {
  const [searchInput, setSearchInput] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (!trimmed) return;
    audioEngine.playWhoosh();
    onGrandSearch(trimmed);
  };

  const WINGS: Array<{
    id: LobbyDestinationWing;
    badge: string;
    title: string;
    subtitle: string;
    accentBorder: string;
    archBg: string;
    icon: string;
    stats: string;
  }> = [
    {
      id: "literature",
      badge: "WEST WING",
      title: "THE READING ROOM",
      subtitle: "Standard Ebooks, 70k+ Deep Stacks & 20k+ LibriVox Audiobooks",
      accentBorder: "hover:border-[#F4C44E]",
      archBg:
        "radial-gradient(circle at 50% 35%, rgba(244,196,78,0.22) 0%, rgba(54,34,20,0.88) 70%, rgba(18,13,10,0.96) 100%)",
      icon: "📖",
      stats: `${bookCount.toLocaleString()} Curated + 90k+ Archives`,
    },
    {
      id: "art",
      badge: "CENTER HALL",
      title: "THE GALLERY",
      subtitle: "Fine Art Paintings, Prints, Photography & Sculpture with Deep Zoom",
      accentBorder: "hover:border-[#F4C44E]",
      archBg:
        "radial-gradient(circle at 50% 35%, rgba(244,196,78,0.20) 0%, rgba(82,20,33,0.88) 70%, rgba(22,7,11,0.96) 100%)",
      icon: "🖼️",
      stats: "1,844 Highlights + Live Museums",
    },
    {
      id: "music",
      badge: "EAST WING",
      title: "THE CONSERVATORY",
      subtitle: "Public-Domain Recordings paired with Engraved Mutopia Sheet Music",
      accentBorder: "hover:border-[#F4C44E]",
      archBg:
        "radial-gradient(circle at 50% 35%, rgba(244,196,78,0.20) 0%, rgba(24,58,40,0.88) 70%, rgba(12,18,14,0.96) 100%)",
      icon: "🎼",
      stats: "1,948 Scores + Verified PD Audio",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      {/* Grand Lobby Welcome Banner + Unified Grand Search */}
      <section className="pixel-panel mx-auto max-w-3xl bg-[#18110D]/92 p-5 text-center sm:p-6">
        <p className="font-pixel text-[9px] tracking-widest text-[#F4C44E]">
          ✦ WELCOME TO THE GREAT LIBRARY OF ALEXANDRIA ✦
        </p>
        <h1 className="mt-2 font-pixel text-xs text-[#F5EBD6] sm:text-base">
          CHOOSE A WING OR SEARCH ALL PUBLIC DOMAIN
        </h1>

        <form
          onSubmit={handleSubmit}
          className="mt-4 flex flex-col gap-2.5 sm:flex-row"
        >
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Grand Search across Books, Art & Music (e.g. Nocturne, Shakespeare, Impressionism)..."
            className="flex-1 border-2 border-[#9C7828] bg-[#100B09] px-3.5 py-2.5 text-sm text-[#F5EBD6] placeholder-[#B8A88A]/55 focus:border-[#F4C44E] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!searchInput.trim()}
            className="pixel-btn bg-[#9C7828] px-5 py-2.5 font-pixel text-[10px] text-[#120D0A]"
          >
            ✦ GRAND SEARCH
          </button>
        </form>
      </section>

      {/* Three Interactive Vaulted Wing Archways */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {WINGS.map((wing) => (
          <button
            key={wing.id}
            type="button"
            onClick={() => onEnterWing(wing.id)}
            className={`pixel-panel group relative flex flex-col items-center overflow-hidden rounded-t-[84px] border-2 border-[#9C7828]/85 p-6 text-center transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_0_32px_rgba(244,196,78,0.35)] ${wing.accentBorder}`}
            style={{ background: wing.archBg }}
          >
            <span className="border border-[#9C7828]/80 bg-[#120D0A]/85 px-2.5 py-0.5 font-pixel text-[7px] text-[#F4C44E]">
              {wing.badge}
            </span>

            <span className="mt-5 text-4xl transition-transform duration-300 group-hover:scale-115">
              {wing.icon}
            </span>

            <h2 className="mt-4 font-pixel text-xs text-[#F4C44E] group-hover:text-[#FFF3B0]">
              {wing.title}
            </h2>

            <p className="mt-2.5 text-xs leading-relaxed text-[#F5EBD6]/85">
              {wing.subtitle}
            </p>

            <div className="mt-auto w-full pt-5">
              <div className="border-t border-[#9C7828]/45 pt-3 text-[11px] text-[#B8A88A]">
                {wing.stats}
              </div>
              <span className="mt-3 inline-block border border-[#F4C44E]/80 bg-[#18110D]/90 px-4 py-1.5 font-pixel text-[8px] text-[#F4C44E] transition-colors group-hover:bg-[#F4C44E] group-hover:text-[#120D0A]">
                ENTER WING →
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
