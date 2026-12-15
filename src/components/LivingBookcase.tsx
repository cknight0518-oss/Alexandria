"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type ReadingRoomFloor = "audiobooks" | "curated" | "deep_stacks";

// Top-to-bottom slot index inside the 500vh towering vertical shaft:
// 0 = Upper Listening Loft (0vh)
// 1 = Upper Mezzanine Rafters & Clerestory Shaft (100vh)
// 2 = Main Floor Warm Bookcase (200vh)
// 3 = Subterranean Stone Arch Vault Shaft (300vh)
// 4 = Deep Stacks Subterranean Vaults (400vh)
const FLOOR_SLOT_INDEX: Record<ReadingRoomFloor, number> = {
  audiobooks: 0,
  curated: 2,
  deep_stacks: 4,
};

interface SpineSpec {
  id: number;
  row: number;
  col: number;
  width: number;
  heightPct: number;
  color: string;
  deepColor: string;
  accent: string;
  deepAccent: string;
  hasDoubleBand: boolean;
}

const SPINE_PALETTE: Array<{
  color: string;
  deepColor: string;
  accent: string;
  deepAccent: string;
}> = [
  { color: "#6E2120", deepColor: "#251E2E", accent: "#D4A43A", deepAccent: "#6DA9B8" },
  { color: "#1E4A39", deepColor: "#142B33", accent: "#C9A14A", deepAccent: "#74B8AD" },
  { color: "#1E3552", deepColor: "#142338", accent: "#D4B45A", deepAccent: "#7CA9D4" },
  { color: "#4E274E", deepColor: "#231C36", accent: "#D4A43A", deepAccent: "#8B95C9" },
  { color: "#6E471B", deepColor: "#262830", accent: "#E0B85A", deepAccent: "#8CA8B8" },
  { color: "#4B2F1D", deepColor: "#1C242E", accent: "#B88C38", deepAccent: "#6B92A3" },
  { color: "#1B4A52", deepColor: "#102B36", accent: "#C9A14A", deepAccent: "#6FC2C2" },
  { color: "#5A2A27", deepColor: "#202230", accent: "#C29538", deepAccent: "#7FA5B8" },
];

// Vast 8-direction travel vectors across the massive -680px wall of shelves
const DIRECTIONS_8: Array<{ x: number; y: number; angle: number }> = [
  { x: 0, y: -560, angle: 90 },
  { x: 520, y: -460, angle: 135 },
  { x: 600, y: 0, angle: 0 },
  { x: 520, y: 460, angle: 45 },
  { x: 0, y: 560, angle: 90 },
  { x: -520, y: 460, angle: 135 },
  { x: -600, y: 0, angle: 0 },
  { x: -520, y: -460, angle: 45 },
];

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const SHELF_ROWS = 9;
const SPINES_PER_ROW = 76;

function generateShelves(): SpineSpec[][] {
  const rand = seededRandom(42019);
  const rows: SpineSpec[][] = [];
  let id = 0;

  for (let r = 0; r < SHELF_ROWS; r++) {
    const row: SpineSpec[] = [];
    for (let c = 0; c < SPINES_PER_ROW; c++) {
      const swatch = SPINE_PALETTE[Math.floor(rand() * SPINE_PALETTE.length)];
      row.push({
        id: id++,
        row: r,
        col: c,
        width: 20 + Math.floor(rand() * 17),
        heightPct: 74 + Math.floor(rand() * 21),
        color: swatch.color,
        deepColor: swatch.deepColor,
        accent: swatch.accent,
        deepAccent: swatch.deepAccent,
        hasDoubleBand: rand() > 0.45,
      });
    }
    rows.push(row);
  }
  return rows;
}

const STATIC_SHELVES = generateShelves();
const TOTAL_SPINES = SHELF_ROWS * SPINES_PER_ROW;

// Central spines visible in the viewport for Spotlight mode
const CENTER_SPINE_IDS: number[] = STATIC_SHELVES.flat()
  .filter((s) => s.row >= 3 && s.row <= 5 && s.col >= 26 && s.col <= 48)
  .map((s) => s.id);

const DUST_MOTES = Array.from({ length: 16 }, (_, idx) => {
  const rand = seededRandom(9001 + idx * 73);
  return {
    id: idx,
    left: `${Math.floor(rand() * 94) + 3}%`,
    top: `${Math.floor(rand() * 82) + 12}%`,
    size: rand() > 0.5 ? 4 : 3,
    duration: `${12 + Math.floor(rand() * 9)}s`,
    delay: `${-Math.floor(rand() * 14)}s`,
  };
});

const VISTA_STARS = Array.from({ length: 38 }, (_, idx) => {
  const rand = seededRandom(55109 + idx * 41);
  return {
    id: idx,
    x: Math.floor(rand() * 308) + 6,
    y: Math.floor(rand() * 92) + 6,
    size: rand() > 0.72 ? 2.5 : 1.5,
    dur: `${2.4 + Math.floor(rand() * 30) / 10}s`,
    delay: `${-Math.floor(rand() * 30) / 10}s`,
  };
});

export function computeLitSpineCount(resultCount: number | null): number {
  if (resultCount === null || resultCount <= 0) return 0;
  if (resultCount <= 5) return Math.min(10, Math.max(6, resultCount + 4));
  if (resultCount <= 25) return 14 + Math.floor((resultCount - 5) / 3);
  if (resultCount <= 120) return 24 + Math.floor((resultCount - 25) / 8);
  return Math.min(54, 36 + Math.floor((resultCount - 120) / 50));
}

/** Atmospheric 100vh transitional shaft between Upper Listening Loft and Main Floor */
function UpperMezzanineShaft() {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#190F14]">
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, #24121B 0%, #1C1113 48%, #1C120B 100%)",
        }}
      />
      {/* Tall vertical wooden library columns & mezzanine balusters */}
      <div
        className="absolute inset-0 opacity-65"
        style={{
          background:
            "repeating-linear-gradient(90deg, transparent 0px, transparent 110px, #351E18 110px, #351E18 134px, #120908 134px, #120908 140px)",
        }}
      />
      {/* Horizontal mezzanine landing beams */}
      <div className="absolute inset-x-0 top-[28%] h-5 border-y-2 border-[#9C7828]/50 bg-[#2E1A15]" />
      <div className="absolute inset-x-0 top-[68%] h-5 border-y-2 border-[#9C7828]/50 bg-[#362016]" />
      {/* Warm hanging brass lanterns */}
      {[20, 50, 80].map((pct) => (
        <div
          key={pct}
          className="absolute top-[42%] flex flex-col items-center"
          style={{ left: `${pct}%`, transform: "translateX(-50%)" }}
        >
          <div className="h-16 w-0.5 bg-[#9C7828]/60" />
          <div
            className="h-24 w-24 rounded-full"
            style={{
              background:
                "radial-gradient(circle, rgba(244,196,78,0.34) 0%, rgba(244,196,78,0.08) 48%, transparent 74%)",
            }}
          />
          <div className="-mt-14 h-5 w-4 border border-[#F4C44E] bg-[#FFF3B0]/85" />
        </div>
      ))}
    </div>
  );
}

/** Atmospheric 100vh subterranean stone descent shaft between Main Floor and Deep Stacks */
function SubterraneanVaultShaft() {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0A1018]">
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, #1C120B 0%, #111822 45%, #070B12 100%)",
        }}
      />
      {/* Descending masonry stone blocks */}
      <div
        className="absolute inset-0 opacity-45"
        style={{
          background:
            "repeating-linear-gradient(0deg, transparent 0px, transparent 44px, rgba(74,117,138,0.22) 44px, rgba(74,117,138,0.22) 48px)",
        }}
      />
      {/* Heavy iron & stone vault pillars */}
      <div
        className="absolute inset-0 opacity-75"
        style={{
          background:
            "repeating-linear-gradient(90deg, transparent 0px, transparent 140px, #121E2B 140px, #121E2B 172px, #05080D 172px, #05080D 178px)",
        }}
      />
      {/* Vault arch crossbeams */}
      <div className="absolute inset-x-0 top-[30%] h-6 border-y-2 border-[#4A758A]/55 bg-[#121F2D]" />
      <div className="absolute inset-x-0 top-[70%] h-6 border-y-2 border-[#4A758A]/55 bg-[#0E1924]" />
      {/* Cool cyan-teal iron vault lanterns */}
      {[22, 50, 78].map((pct) => (
        <div
          key={pct}
          className="absolute top-[45%] flex flex-col items-center"
          style={{ left: `${pct}%`, transform: "translateX(-50%)" }}
        >
          <div className="h-16 w-0.5 bg-[#4A758A]/70" />
          <div
            className="h-28 w-28 rounded-full"
            style={{
              background:
                "radial-gradient(circle, rgba(103,212,232,0.32) 0%, rgba(69,150,173,0.09) 48%, transparent 74%)",
            }}
          />
          <div className="-mt-16 h-5 w-4 border border-[#67D4E8] bg-[#CCF7FF]/85" />
        </div>
      ))}
    </div>
  );
}

function UpperListeningLoft({
  vistaMode,
  isLit,
}: {
  vistaMode: boolean;
  isLit: boolean;
}) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#160D14]">
      {/* Cozy mahogany loft wood paneling */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "repeating-linear-gradient(90deg, #24131D 0px, #24131D 38px, #1B0D15 38px, #1B0D15 40px)",
        }}
      />

      {/* Sloped attic ceiling rafters */}
      <div
        className="absolute inset-x-0 top-0 h-20 border-b-4 border-[#3E242E]"
        style={{
          background: "linear-gradient(180deg, #11080E 0%, #26141F 100%)",
        }}
      />

      {/* Panoramic Arched 8-Bit Window overlooking Twilight Alexandria */}
      <div
        className={`absolute inset-x-0 top-14 bottom-12 mx-auto flex items-center justify-center px-4 transition-transform duration-700 ${
          vistaMode ? "scale-[1.06]" : "scale-100"
        }`}
      >
        <div className="relative h-full max-h-[600px] w-full max-w-4xl overflow-hidden rounded-t-[160px] border-[10px] border-[#3C222B] bg-[#0B1026] shadow-[inset_0_0_50px_rgba(0,0,0,0.7),0_0_40px_rgba(244,196,78,0.12)] ring-2 ring-[#9C7828]/60">
          <svg
            viewBox="0 0 320 200"
            preserveAspectRatio="xMidYMid slice"
            shapeRendering="crispEdges"
            className="h-full w-full"
          >
            <defs>
              <linearGradient id="loft-sky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#080C1F" />
                <stop offset="45%" stopColor="#161D42" />
                <stop offset="76%" stopColor="#3B2B54" />
                <stop offset="100%" stopColor="#7A4448" />
              </linearGradient>
              <linearGradient id="loft-sea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1A1D3D" />
                <stop offset="100%" stopColor="#090D1F" />
              </linearGradient>
            </defs>

            <rect x="0" y="0" width="320" height="146" fill="url(#loft-sky)" />

            {VISTA_STARS.map((star) => (
              <rect
                key={star.id}
                x={star.x}
                y={star.y}
                width={star.size}
                height={star.size}
                fill="#FFF4D2"
                className="animate-star"
                style={
                  {
                    "--star-dur": star.dur,
                    "--star-delay": star.delay,
                  } as React.CSSProperties
                }
              />
            ))}

            {/* Crescent Moon */}
            <g>
              <circle cx="246" cy="40" r="18" fill="#F4C44E" opacity="0.12" />
              <rect x="240" y="30" width="12" height="20" fill="#FFF3B0" />
              <rect x="238" y="32" width="16" height="16" fill="#FFF3B0" />
              <rect x="244" y="31" width="11" height="16" fill="#111838" />
              <rect x="246" y="33" width="10" height="12" fill="#111838" />
            </g>

            {/* Drifting Twilight Clouds */}
            <g className="animate-cloud" opacity="0.45">
              <rect x="44" y="54" width="36" height="4" fill="#6F547B" />
              <rect x="52" y="50" width="22" height="4" fill="#8C688A" />
              <rect x="150" y="68" width="44" height="4" fill="#6F547B" />
              <rect x="160" y="64" width="24" height="4" fill="#8C688A" />
            </g>

            {/* Distant Mountain Ridges */}
            <polygon
              points="0,140 36,104 78,124 128,96 184,126 238,100 288,120 320,108 320,148 0,148"
              fill="#231B38"
            />
            <polygon
              points="0,144 48,118 96,132 156,112 212,134 268,116 320,130 320,148 0,148"
              fill="#19152E"
            />

            {/* Distant Spires & Lighthouse of Alexandria */}
            <g fill="#120F24">
              <rect x="252" y="102" width="10" height="42" />
              <rect x="254" y="92" width="6" height="10" />
              <rect x="255" y="88" width="4" height="4" fill="#F4C44E" />
              <polygon
                points="257,90 198,74 198,86"
                fill="#F4C44E"
                opacity="0.16"
              />
              <rect x="86" y="124" width="26" height="20" />
              <rect x="90" y="118" width="18" height="6" />
              <rect x="94" y="114" width="10" height="4" />
              <rect x="122" y="128" width="18" height="16" />
              <rect x="126" y="123" width="10" height="5" />
            </g>

            {/* Tiny Warm Town Windows */}
            {[90, 96, 102, 106, 126, 132, 152, 158, 174, 214, 222].map((wx, i) => (
              <rect
                key={wx}
                x={wx}
                y={134 + (i % 2) * 4}
                width="2"
                height="2"
                fill="#F4C44E"
                opacity="0.85"
              />
            ))}

            {/* Shimmering Harbor Sea */}
            <rect x="0" y="144" width="320" height="56" fill="url(#loft-sea)" />
            {[150, 158, 168, 178, 188].map((ry, i) => (
              <rect
                key={ry}
                x={236 + (i % 2) * 4}
                y={ry}
                width={18 - i * 2}
                height="2"
                fill="#F4C44E"
                opacity={0.45 - i * 0.06}
              />
            ))}

            {/* Foreground Pine Silhouettes */}
            <polygon points="0,200 18,150 38,200" fill="#0B0914" />
            <polygon points="24,200 44,162 66,200" fill="#0E0B18" />
            <polygon points="274,200 296,154 320,200" fill="#0B0914" />
          </svg>

          {/* Arched Window Mullions */}
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute inset-y-0 left-1/3 w-2 bg-[#2C1820]/90" />
            <div className="absolute inset-y-0 right-1/3 w-2 bg-[#2C1820]/90" />
            <div className="absolute inset-x-0 top-1/2 h-2 bg-[#2C1820]/90" />
          </div>

          {isLit && (
            <div
              className="pointer-events-none absolute inset-0 transition-opacity duration-500"
              style={{
                boxShadow: "inset 0 0 65px 12px rgba(244, 196, 78, 0.32)",
              }}
            />
          )}
        </div>
      </div>

      {/* Wooden Windowsill + 8-Bit Gramophone */}
      <div className="absolute inset-x-0 bottom-0 h-14 border-t-4 border-[#5C363B] bg-[#24121B]">
        <div className="absolute bottom-4 left-8 hidden sm:block">
          <svg
            width="58"
            height="54"
            viewBox="0 0 16 15"
            shapeRendering="crispEdges"
            aria-hidden="true"
          >
            <rect x="8" y="1" width="5" height="2" fill="#F4C44E" />
            <rect x="9" y="3" width="5" height="3" fill="#D4A43A" />
            <rect x="7" y="4" width="3" height="3" fill="#B88C38" />
            <rect x="5" y="6" width="3" height="3" fill="#9C7828" />
            <rect x="2" y="9" width="10" height="1" fill="#F4C44E" />
            <rect x="2" y="10" width="10" height="4" fill="#4E2129" />
            <rect x="3" y="11" width="8" height="2" fill="#321319" />
            <rect x="12" y="11" width="2" height="1" fill="#F4C44E" />
          </svg>
        </div>
      </div>

      {/* Soft vignette */}
      <div
        className="absolute inset-0 transition-opacity duration-700"
        style={{
          background:
            "radial-gradient(circle at 50% 45%, rgba(16,10,18,0.08) 0%, rgba(16,10,18,0.52) 75%, rgba(10,6,12,0.82) 100%)",
          opacity: vistaMode ? 0.32 : 0.85,
        }}
      />

      {DUST_MOTES.map((mote) => (
        <span
          key={mote.id}
          className="animate-dust absolute bg-[#F4C44E]/60"
          style={
            {
              left: mote.left,
              top: mote.top,
              width: `${mote.size}px`,
              height: `${mote.size}px`,
              "--dust-duration": mote.duration,
              "--dust-delay": mote.delay,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

function BookcaseFloorScene({
  isDeep,
  offset,
  zooming,
  litIds,
  spotlightMode,
  hideCat = false,
}: {
  isDeep: boolean;
  offset: { x: number; y: number };
  zooming: boolean;
  litIds: Set<number>;
  spotlightMode: boolean;
  hideCat?: boolean;
}) {
  return (
    <div
      className={`relative h-full w-full overflow-hidden ${
        isDeep ? "bg-[#070B12]" : "bg-[#120D0A]"
      }`}
    >
      {/* Vast -680px tiled bookcase wall for long-distance camera travel */}
      <div
        className="absolute -inset-[680px] flex flex-col justify-between will-change-transform"
        style={{
          transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${
            zooming ? 0.94 : 1
          })`,
          transition:
            "transform 980ms cubic-bezier(0.16, 1, 0.3, 1)",
          backfaceVisibility: "hidden",
          contain: "layout style paint",
        }}
      >
        {STATIC_SHELVES.map((row, rowIdx) => (
          <div
            key={rowIdx}
            className={`relative flex flex-1 flex-col justify-end border-b-[14px] ${
              isDeep
                ? "border-[#1C2A3A] bg-[#0B121B]"
                : "border-[#472E1E] bg-[#1C120B]"
            }`}
          >
            <div
              className={`absolute inset-x-0 bottom-[-4px] h-[3px] ${
                isDeep ? "bg-[#314A63]/65" : "bg-[#64422B]/70"
              }`}
            />
            <div
              className={`absolute inset-x-0 bottom-[-14px] h-[4px] ${
                isDeep ? "bg-[#05080D]" : "bg-[#160D08]"
              }`}
            />

            <div className="flex h-full items-end gap-[3px] px-4 pt-4">
              {row.map((spine) => {
                const isLit = litIds.has(spine.id);
                const isSpotlight = isLit && spotlightMode && !isDeep;
                const baseColor = isDeep ? spine.deepColor : spine.color;
                const bandColor = isDeep ? spine.deepAccent : spine.accent;
                const litBg = isDeep ? "#4596AD" : "#B98324";
                const litGlow = isDeep
                  ? "0 0 22px 6px rgba(103, 212, 232, 0.85)"
                  : "0 0 22px 6px rgba(244, 196, 78, 0.9)";

                return (
                  <div
                    key={spine.id}
                    className="relative shrink-0 rounded-t-[2px]"
                    style={{
                      width: `${spine.width}px`,
                      height: `${spine.heightPct}%`,
                      backgroundColor: isSpotlight
                        ? "#FFF0A8"
                        : isLit
                          ? litBg
                          : baseColor,
                      borderLeft: "2px solid rgba(255,255,255,0.10)",
                      borderRight: "2px solid rgba(0,0,0,0.52)",
                      borderTop: "2px solid rgba(255,255,255,0.14)",
                      boxShadow: isSpotlight
                        ? "0 0 42px 16px rgba(244, 196, 78, 1), 0 0 85px 28px rgba(255, 243, 176, 0.78)"
                        : isLit
                          ? litGlow
                          : "none",
                      transform: isSpotlight
                        ? "translateY(-12px) scale(1.12)"
                        : isLit
                          ? "translateY(-5px)"
                          : "translateY(0)",
                      zIndex: isSpotlight ? 20 : isLit ? 5 : 1,
                      transition: isSpotlight
                        ? "background-color 1050ms ease-out, box-shadow 1050ms ease-out, transform 1050ms cubic-bezier(0.22, 1, 0.36, 1)"
                        : "background-color 480ms ease-out, box-shadow 480ms ease-out, transform 480ms ease-out",
                    }}
                  >
                    <div
                      className="absolute inset-x-[2px] top-[14%] h-[3px]"
                      style={{
                        backgroundColor: isLit
                          ? isDeep
                            ? "#DCF8FF"
                            : "#FFF8D6"
                          : bandColor,
                        opacity: isLit ? 1 : 0.72,
                      }}
                    />
                    {spine.hasDoubleBand && (
                      <div
                        className="absolute inset-x-[2px] top-[24%] h-[2px]"
                        style={{
                          backgroundColor: isLit
                            ? isDeep
                              ? "#DCF8FF"
                              : "#FFF8D6"
                            : bandColor,
                          opacity: isLit ? 0.95 : 0.55,
                        }}
                      />
                    )}
                    <div
                      className="absolute inset-x-[2px] bottom-[14%] h-[3px]"
                      style={{
                        backgroundColor: isLit
                          ? isDeep
                            ? "#DCF8FF"
                            : "#FFF8D6"
                          : bandColor,
                        opacity: isLit ? 0.95 : 0.6,
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Vignette */}
      <div
        className="absolute inset-0"
        style={{
          background: isDeep
            ? "radial-gradient(circle at 50% 42%, rgba(8,14,24,0.28) 0%, rgba(6,11,20,0.78) 76%, rgba(3,6,12,0.94) 100%)"
            : "radial-gradient(circle at 50% 42%, rgba(18,13,10,0.26) 0%, rgba(18,13,10,0.74) 78%, rgba(10,6,4,0.9) 100%)",
        }}
      />

      {/* Left flickering sconce */}
      <div className="absolute left-4 top-20 hidden sm:block">
        <div className="animate-candle relative flex flex-col items-center">
          <div
            className="h-24 w-24 rounded-full"
            style={{
              background: isDeep
                ? "radial-gradient(circle, rgba(103,212,232,0.26) 0%, rgba(69,150,173,0.08) 45%, transparent 72%)"
                : "radial-gradient(circle, rgba(244,196,78,0.28) 0%, rgba(244,196,78,0.08) 45%, transparent 72%)",
            }}
          />
          <div
            className={`absolute top-5 h-3 w-2 ${
              isDeep ? "bg-[#CCF7FF]" : "bg-[#FFF3B0]"
            }`}
          />
          <div
            className={`absolute top-7 h-2 w-3 ${
              isDeep ? "bg-[#67D4E8]" : "bg-[#F4C44E]"
            }`}
          />
          <div
            className={`absolute top-9 h-7 w-3 border ${
              isDeep
                ? "border-[#4A758A] bg-[#1A2A38]"
                : "border-[#9C7828] bg-[#F5EBD6]"
            }`}
          />
          <div
            className={`absolute top-16 h-2 w-7 ${
              isDeep
                ? "bg-[#162230] ring-1 ring-[#4A758A]"
                : "bg-[#472E1E] ring-1 ring-[#9C7828]"
            }`}
          />
        </div>
      </div>

      {/* Right flickering sconce */}
      <div className="absolute right-4 top-20 hidden sm:block">
        <div
          className="animate-candle relative flex flex-col items-center"
          style={{ animationDelay: "0.7s" }}
        >
          <div
            className="h-24 w-24 rounded-full"
            style={{
              background: isDeep
                ? "radial-gradient(circle, rgba(103,212,232,0.26) 0%, rgba(69,150,173,0.08) 45%, transparent 72%)"
                : "radial-gradient(circle, rgba(244,196,78,0.28) 0%, rgba(244,196,78,0.08) 45%, transparent 72%)",
            }}
          />
          <div
            className={`absolute top-5 h-3 w-2 ${
              isDeep ? "bg-[#CCF7FF]" : "bg-[#FFF3B0]"
            }`}
          />
          <div
            className={`absolute top-7 h-2 w-3 ${
              isDeep ? "bg-[#67D4E8]" : "bg-[#F4C44E]"
            }`}
          />
          <div
            className={`absolute top-9 h-7 w-3 border ${
              isDeep
                ? "border-[#4A758A] bg-[#1A2A38]"
                : "border-[#9C7828] bg-[#F5EBD6]"
            }`}
          />
          <div
            className={`absolute top-16 h-2 w-7 ${
              isDeep
                ? "bg-[#162230] ring-1 ring-[#4A758A]"
                : "bg-[#472E1E] ring-1 ring-[#9C7828]"
            }`}
          />
        </div>
      </div>

      {/* Drifting pixel dust motes */}
      {DUST_MOTES.map((mote) => (
        <span
          key={mote.id}
          className={`animate-dust absolute ${
            isDeep ? "bg-[#7CE4F5]/45" : "bg-[#F4C44E]/55"
          }`}
          style={
            {
              left: mote.left,
              top: mote.top,
              width: `${mote.size}px`,
              height: `${mote.size}px`,
              "--dust-duration": mote.duration,
              "--dust-delay": mote.delay,
            } as React.CSSProperties
          }
        />
      ))}

      {/* Idle blinking 8-bit pixel library cat (Main Floor only) */}
      {!isDeep && !hideCat && (
        <div className="absolute bottom-3 right-5 hidden opacity-90 sm:block">
          <svg
            width="52"
            height="42"
            viewBox="0 0 13 11"
            shapeRendering="crispEdges"
            aria-hidden="true"
          >
            <rect x="2" y="1" width="2" height="2" fill="#231915" />
            <rect x="7" y="1" width="2" height="2" fill="#231915" />
            <rect x="3" y="2" width="1" height="1" fill="#8C5A44" />
            <rect x="7" y="2" width="1" height="1" fill="#8C5A44" />
            <rect x="2" y="3" width="7" height="4" fill="#231915" />
            <g className="animate-cat-blink">
              <rect x="3" y="4" width="1" height="1" fill="#F4C44E" />
              <rect x="7" y="4" width="1" height="1" fill="#F4C44E" />
            </g>
            <rect x="5" y="5" width="1" height="1" fill="#C98A6B" />
            <rect x="3" y="7" width="7" height="3" fill="#231915" />
            <rect x="10" y="8" width="2" height="2" fill="#231915" />
            <rect x="11" y="6" width="1" height="2" fill="#231915" />
            <rect x="3" y="10" width="2" height="1" fill="#3B2B24" />
            <rect x="7" y="10" width="2" height="1" fill="#3B2B24" />
          </svg>
        </div>
      )}
    </div>
  );
}

interface LivingBookcaseProps {
  floor?: ReadingRoomFloor;
  vistaMode?: boolean;
  zoomTrigger: number;
  resultCount: number | null;
  spotlightMode?: boolean;
  hideCat?: boolean;
}

export function LivingBookcase({
  floor = "curated",
  vistaMode = false,
  zoomTrigger,
  resultCount,
  spotlightMode = false,
  hideCat = false,
}: LivingBookcaseProps) {
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [zooming, setZooming] = useState(false);
  const [streakAngle, setStreakAngle] = useState<number>(0);
  const [streakKey, setStreakKey] = useState<number>(0);
  const [settledFloor, setSettledFloor] = useState<ReadingRoomFloor>(floor);

  const travelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const zoomTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const traveling = settledFloor !== floor;

  // Physical multi-story vertical camera flight (200vh per floor, 400vh Loft <-> Deep Stacks)
  useEffect(() => {
    if (settledFloor === floor) return;

    const rafId = requestAnimationFrame(() => {
      setStreakAngle(90);
      setStreakKey((k) => k + 1);
    });

    if (travelTimerRef.current) clearTimeout(travelTimerRef.current);
    travelTimerRef.current = setTimeout(() => {
      setSettledFloor(floor);
    }, 1450);

    return () => {
      cancelAnimationFrame(rafId);
      if (travelTimerRef.current) clearTimeout(travelTimerRef.current);
    };
  }, [floor, settledFloor]);

  // Vast 8-direction search travel: always flies far across the giant -680px wall
  useEffect(() => {
    if (zoomTrigger === 0) return;

    const rafId = requestAnimationFrame(() => {
      setOffset((prev) => {
        // Pick a direction pointing away from our current quadrant so every search travels 600-1000px!
        const farCandidates = DIRECTIONS_8.filter((d) => {
          const dist = Math.hypot(d.x - prev.x, d.y - prev.y);
          return dist >= 650;
        });
        const pool = farCandidates.length > 0 ? farCandidates : DIRECTIONS_8;
        const dir = pool[Math.floor(Math.random() * pool.length)];

        setStreakAngle(dir.angle);
        setStreakKey((k) => k + 1);
        return { x: dir.x, y: dir.y };
      });
      setZooming(true);
    });

    if (zoomTimerRef.current) clearTimeout(zoomTimerRef.current);
    zoomTimerRef.current = setTimeout(() => {
      setZooming(false);
    }, 520);

    return () => {
      cancelAnimationFrame(rafId);
      if (zoomTimerRef.current) clearTimeout(zoomTimerRef.current);
    };
  }, [zoomTrigger]);

  const litIds = useMemo(() => {
    const set = new Set<number>();

    // Compute the exact (row, col) currently centered in the viewport after `offset`
    const centerRow = Math.max(
      1,
      Math.min(SHELF_ROWS - 2, Math.round(4 - offset.y / 245))
    );
    const centerCol = Math.max(
      4,
      Math.min(SPINES_PER_ROW - 5, Math.round(SPINES_PER_ROW / 2 - offset.x / 31))
    );

    if (spotlightMode) {
      const visibleCenterSpines = STATIC_SHELVES.flat()
        .filter(
          (s) =>
            Math.abs(s.row - centerRow) <= 1 &&
            Math.abs(s.col - centerCol) <= 4
        )
        .map((s) => s.id);
      const pool =
        visibleCenterSpines.length > 0 ? visibleCenterSpines : CENTER_SPINE_IDS;
      const idx = Math.abs(zoomTrigger * 7 + 3) % Math.max(1, pool.length);
      set.add(pool[idx]);
      return set;
    }

    const count = computeLitSpineCount(resultCount);
    if (count === 0) return set;

    // Guarantee glowing spines appear right in the visible viewport area
    const visibleSpines = STATIC_SHELVES.flat()
      .filter(
        (s) =>
          Math.abs(s.row - centerRow) <= 2 &&
          Math.abs(s.col - centerCol) <= 18
      )
      .map((s) => s.id);

    const rand = seededRandom(1337 + zoomTrigger * 97 + (resultCount ?? 0) * 13);
    const targetVisible = Math.min(count, visibleSpines.length);
    let guard = 0;
    while (set.size < targetVisible && guard < 600) {
      guard++;
      set.add(visibleSpines[Math.floor(rand() * visibleSpines.length)]);
    }
    return set;
  }, [resultCount, zoomTrigger, spotlightMode, offset.x, offset.y]);

  const activeSlot = FLOOR_SLOT_INDEX[floor];
  const isDeep = floor === "deep_stacks";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] overflow-hidden bg-[#070B12]"
    >
      {/* Towering 5-Story Vertical Camera Tower (500vh) */}
      <div
        className="relative h-[500vh] w-full will-change-transform"
        style={{
          transform: `translate3d(0, ${-activeSlot * 100}vh, 0)`,
          transition: "transform 1380ms cubic-bezier(0.22, 1, 0.36, 1)",
          backfaceVisibility: "hidden",
        }}
      >
        {/* Slot 0 (0vh): Upper Listening Loft */}
        <div className="relative h-[100vh] w-full overflow-hidden">
          {(traveling || floor === "audiobooks") && (
            <UpperListeningLoft
              vistaMode={vistaMode}
              isLit={floor === "audiobooks" && Boolean(resultCount && resultCount > 0)}
            />
          )}
          <div className="absolute inset-x-0 bottom-0 z-20 h-3 border-t-2 border-[#9C7828]/50 bg-[#261410] shadow-[0_6px_18px_rgba(0,0,0,0.85)]" />
        </div>

        {/* Slot 1 (100vh): Upper Mezzanine Rafters Shaft (mounted only during flight) */}
        <div className="relative h-[100vh] w-full overflow-hidden">
          {traveling && <UpperMezzanineShaft />}
        </div>

        {/* Slot 2 (200vh): Main Floor Warm Bookcase */}
        <div className="relative h-[100vh] w-full overflow-hidden">
          {(traveling || floor === "curated") && (
            <BookcaseFloorScene
              isDeep={false}
              offset={floor === "curated" ? offset : { x: 0, y: 0 }}
              zooming={floor === "curated" && zooming}
              litIds={floor === "curated" ? litIds : new Set()}
              spotlightMode={floor === "curated" && spotlightMode}
              hideCat={hideCat}
            />
          )}
          <div className="absolute inset-x-0 bottom-0 z-20 h-4 border-t-2 border-[#4A758A]/60 bg-[#101924] shadow-[0_8px_22px_rgba(0,0,0,0.92)]" />
        </div>

        {/* Slot 3 (300vh): Subterranean Stone Vault Descent Shaft (mounted only during flight) */}
        <div className="relative h-[100vh] w-full overflow-hidden">
          {traveling && <SubterraneanVaultShaft />}
        </div>

        {/* Slot 4 (400vh): Subterranean Deep Stacks Vault */}
        <div className="relative h-[100vh] w-full overflow-hidden">
          {(traveling || floor === "deep_stacks") && (
            <BookcaseFloorScene
              isDeep={true}
              offset={floor === "deep_stacks" ? offset : { x: 0, y: 0 }}
              zooming={floor === "deep_stacks" && zooming}
              litIds={floor === "deep_stacks" ? litIds : new Set()}
              spotlightMode={false}
            />
          )}
        </div>
      </div>

      {/* Motion-blur speed streaks during vertical shaft flight or long-distance search zoom */}
      {streakKey > 0 && (
        <div
          key={streakKey}
          className="animate-zoom-streak absolute inset-0 z-30"
          style={{
            background: isDeep
              ? `repeating-linear-gradient(${streakAngle}deg, transparent 0px, transparent 22px, rgba(103, 212, 232, 0.36) 25px, transparent 30px)`
              : `repeating-linear-gradient(${streakAngle}deg, transparent 0px, transparent 22px, rgba(244, 196, 78, 0.38) 25px, transparent 30px)`,
          }}
        />
      )}
    </div>
  );
}
