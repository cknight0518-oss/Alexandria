"use client";

import { useEffect, useMemo, useState } from "react";

interface SpineSpec {
  id: number;
  row: number;
  col: number;
  width: number;
  heightPct: number;
  color: string;
  accent: string;
  hasDoubleBand: boolean;
}

const SPINE_PALETTE: Array<{ color: string; accent: string }> = [
  { color: "#6E2120", accent: "#D4A43A" }, // crimson
  { color: "#1E4A39", accent: "#C9A14A" }, // forest
  { color: "#1E3552", accent: "#D4B45A" }, // navy
  { color: "#4E274E", accent: "#D4A43A" }, // plum
  { color: "#6E471B", accent: "#E0B85A" }, // ochre
  { color: "#4B2F1D", accent: "#B88C38" }, // chestnut
  { color: "#1B4A52", accent: "#C9A14A" }, // slate teal
  { color: "#5A2A27", accent: "#C29538" }, // burgundy
];

const DIRECTIONS_8: Array<{ x: number; y: number; angle: number }> = [
  { x: 0, y: -190, angle: 90 }, // N
  { x: 170, y: -150, angle: 135 }, // NE
  { x: 210, y: 0, angle: 0 }, // E
  { x: 170, y: 150, angle: 45 }, // SE
  { x: 0, y: 190, angle: 90 }, // S
  { x: -170, y: 150, angle: 135 }, // SW
  { x: -210, y: 0, angle: 0 }, // W
  { x: -170, y: -150, angle: 45 }, // NW
];

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const SHELF_ROWS = 6;
const SPINES_PER_ROW = 34;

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
        width: 24 + Math.floor(rand() * 20),
        heightPct: 68 + Math.floor(rand() * 26),
        color: swatch.color,
        accent: swatch.accent,
        hasDoubleBand: rand() > 0.45,
      });
    }
    rows.push(row);
  }
  return rows;
}

const STATIC_SHELVES = generateShelves();
const TOTAL_SPINES = SHELF_ROWS * SPINES_PER_ROW;

// Central spines visible in the main viewport for single-book Spotlight mode
const CENTER_SPINE_IDS: number[] = STATIC_SHELVES.flat()
  .filter((s) => s.row >= 2 && s.row <= 3 && s.col >= 11 && s.col <= 22)
  .map((s) => s.id);

const DUST_MOTES = Array.from({ length: 12 }, (_, idx) => {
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

export function computeLitSpineCount(resultCount: number | null): number {
  if (resultCount === null || resultCount <= 0) return 0;
  if (resultCount <= 5) return Math.min(6, Math.max(4, resultCount + 2));
  if (resultCount <= 25) return 8 + Math.floor((resultCount - 5) / 4);
  if (resultCount <= 120) return 14 + Math.floor((resultCount - 25) / 14);
  return Math.min(28, 20 + Math.floor((resultCount - 120) / 80));
}

interface LivingBookcaseProps {
  zoomTrigger: number;
  resultCount: number | null;
  spotlightMode?: boolean;
}

export function LivingBookcase({
  zoomTrigger,
  resultCount,
  spotlightMode = false,
}: LivingBookcaseProps) {
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [streakAngle, setStreakAngle] = useState<number>(0);
  const [streakKey, setStreakKey] = useState<number>(0);

  useEffect(() => {
    if (zoomTrigger === 0) return;
    const dir =
      DIRECTIONS_8[Math.floor(Math.random() * DIRECTIONS_8.length)];
    setOffset((prev) => ({
      x: Math.max(-210, Math.min(210, prev.x * 0.15 + dir.x)),
      y: Math.max(-190, Math.min(190, prev.y * 0.15 + dir.y)),
    }));
    setStreakAngle(dir.angle);
    setStreakKey((k) => k + 1);
  }, [zoomTrigger]);

  const litIds = useMemo(() => {
    const set = new Set<number>();

    if (spotlightMode) {
      const idx =
        Math.abs(zoomTrigger * 7 + 3) % Math.max(1, CENTER_SPINE_IDS.length);
      set.add(CENTER_SPINE_IDS[idx]);
      return set;
    }

    const count = computeLitSpineCount(resultCount);
    if (count === 0) return set;

    const rand = seededRandom(1337 + zoomTrigger * 97 + (resultCount ?? 0) * 13);
    let guard = 0;
    while (set.size < count && guard < 400) {
      guard++;
      set.add(Math.floor(rand() * TOTAL_SPINES));
    }
    return set;
  }, [resultCount, zoomTrigger, spotlightMode]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] overflow-hidden bg-[#120D0A]"
    >
      {/* Single GPU-cached tiled bookcase texture: pure translate3d avoids re-rasterization jank */}
      <div
        className="absolute -inset-[260px] flex flex-col justify-between will-change-transform"
        style={{
          transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
          transition: "transform 620ms cubic-bezier(0.22, 1, 0.36, 1)",
          backfaceVisibility: "hidden",
          contain: "layout style paint",
        }}
      >
        {STATIC_SHELVES.map((row, rowIdx) => (
          <div
            key={rowIdx}
            className="relative flex flex-1 flex-col justify-end border-b-[14px] border-[#472E1E] bg-[#1C120B]"
          >
            <div className="absolute inset-x-0 bottom-[-4px] h-[3px] bg-[#64422B]/70" />
            <div className="absolute inset-x-0 bottom-[-14px] h-[4px] bg-[#160D08]" />

            <div className="flex h-full items-end gap-[3px] px-4 pt-4">
              {row.map((spine) => {
                const isLit = litIds.has(spine.id);
                const isSpotlight = isLit && spotlightMode;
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
                          ? "#B98324"
                          : spine.color,
                      borderLeft: "2px solid rgba(255,255,255,0.12)",
                      borderRight: "2px solid rgba(0,0,0,0.48)",
                      borderTop: "2px solid rgba(255,255,255,0.16)",
                      boxShadow: isSpotlight
                        ? "0 0 42px 16px rgba(244, 196, 78, 1), 0 0 85px 28px rgba(255, 243, 176, 0.78)"
                        : isLit
                          ? "0 0 22px 6px rgba(244, 196, 78, 0.9)"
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
                        backgroundColor: isLit ? "#FFF8D6" : spine.accent,
                        opacity: isLit ? 1 : 0.72,
                      }}
                    />
                    {spine.hasDoubleBand && (
                      <div
                        className="absolute inset-x-[2px] top-[24%] h-[2px]"
                        style={{
                          backgroundColor: isLit ? "#FFF8D6" : spine.accent,
                          opacity: isLit ? 0.95 : 0.55,
                        }}
                      />
                    )}
                    <div
                      className="absolute inset-x-[2px] bottom-[14%] h-[3px]"
                      style={{
                        backgroundColor: isLit ? "#FFF8D6" : spine.accent,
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

      {/* Motion-blur speed streaks during 8-direction ladder zoom */}
      {streakKey > 0 && (
        <div
          key={streakKey}
          className="animate-zoom-streak absolute inset-0"
          style={{
            background: `repeating-linear-gradient(${streakAngle}deg, transparent 0px, transparent 22px, rgba(244, 196, 78, 0.34) 25px, transparent 30px)`,
          }}
        />
      )}

      {/* Warm vignette for readability */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 42%, rgba(18,13,10,0.26) 0%, rgba(18,13,10,0.74) 78%, rgba(10,6,4,0.9) 100%)",
        }}
      />

      {/* Left flickering pixel candle sconce (radial gradient halo avoids blur repaint) */}
      <div className="absolute left-4 top-20 hidden sm:block">
        <div className="animate-candle relative flex flex-col items-center">
          <div
            className="h-24 w-24 rounded-full"
            style={{
              background:
                "radial-gradient(circle, rgba(244,196,78,0.28) 0%, rgba(244,196,78,0.08) 45%, transparent 72%)",
            }}
          />
          <div className="absolute top-5 h-3 w-2 bg-[#FFF3B0]" />
          <div className="absolute top-7 h-2 w-3 bg-[#F4C44E]" />
          <div className="absolute top-9 h-7 w-3 border border-[#9C7828] bg-[#F5EBD6]" />
          <div className="absolute top-16 h-2 w-7 bg-[#472E1E] ring-1 ring-[#9C7828]" />
        </div>
      </div>

      {/* Right flickering pixel candle sconce */}
      <div className="absolute right-4 top-20 hidden sm:block">
        <div
          className="animate-candle relative flex flex-col items-center"
          style={{ animationDelay: "0.7s" }}
        >
          <div
            className="h-24 w-24 rounded-full"
            style={{
              background:
                "radial-gradient(circle, rgba(244,196,78,0.28) 0%, rgba(244,196,78,0.08) 45%, transparent 72%)",
            }}
          />
          <div className="absolute top-5 h-3 w-2 bg-[#FFF3B0]" />
          <div className="absolute top-7 h-2 w-3 bg-[#F4C44E]" />
          <div className="absolute top-9 h-7 w-3 border border-[#9C7828] bg-[#F5EBD6]" />
          <div className="absolute top-16 h-2 w-7 bg-[#472E1E] ring-1 ring-[#9C7828]" />
        </div>
      </div>

      {/* Drifting pixel dust motes */}
      {DUST_MOTES.map((mote) => (
        <span
          key={mote.id}
          className="animate-dust absolute bg-[#F4C44E]/55"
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

      {/* Idle blinking 8-bit pixel library cat */}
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
    </div>
  );
}
