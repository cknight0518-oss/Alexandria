"use client";

import { useEffect, useMemo, useRef, useState } from "react";

interface CubbySpec {
  id: number;
  row: number;
  col: number;
  kind: "record" | "folio";
  sleeveBg: string;
  labelBg: string;
  accent: string;
}

const SLEEVE_PALETTES: Array<{
  sleeveBg: string;
  labelBg: string;
  accent: string;
}> = [
  { sleeveBg: "#5B2125", labelBg: "#D4A43A", accent: "#F4C44E" }, // oxblood + gold
  { sleeveBg: "#1F4435", labelBg: "#C9963A", accent: "#E6C16E" }, // emerald + brass
  { sleeveBg: "#21324D", labelBg: "#D4A43A", accent: "#F2D17B" }, // navy + gold
  { sleeveBg: "#4B2846", labelBg: "#C48B3B", accent: "#E8C06A" }, // plum + ochre
  { sleeveBg: "#634320", labelBg: "#9E2A2B", accent: "#F4C44E" }, // ochre + crimson
  { sleeveBg: "#3B281E", labelBg: "#B88C38", accent: "#E6BA55" }, // mahogany + gold
];

const CONSERVATORY_DIRECTIONS: Array<{ x: number; y: number; angle: number }> = [
  { x: 0, y: -480, angle: 90 },
  { x: 480, y: -380, angle: 135 },
  { x: 560, y: 0, angle: 0 },
  { x: 480, y: 380, angle: 45 },
  { x: 0, y: 480, angle: 90 },
  { x: -480, y: 380, angle: 135 },
  { x: -560, y: 0, angle: 0 },
  { x: -480, y: -380, angle: 45 },
];

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const PARLOR_ROWS = 7;
const CUBBIES_PER_ROW = 16;

function generateParlorCubbies(): CubbySpec[][] {
  const rand = seededRandom(73915);
  const rows: CubbySpec[][] = [];
  let id = 0;

  for (let r = 0; r < PARLOR_ROWS; r++) {
    const row: CubbySpec[] = [];
    for (let c = 0; c < CUBBIES_PER_ROW; c++) {
      const pal = SLEEVE_PALETTES[Math.floor(rand() * SLEEVE_PALETTES.length)];
      row.push({
        id: id++,
        row: r,
        col: c,
        kind: rand() > 0.38 ? "record" : "folio",
        sleeveBg: pal.sleeveBg,
        labelBg: pal.labelBg,
        accent: pal.accent,
      });
    }
    rows.push(row);
  }
  return rows;
}

const PARLOR_WALL = generateParlorCubbies();

const FLOATING_NOTES = Array.from({ length: 14 }, (_, idx) => {
  const rand = seededRandom(61209 + idx * 83);
  return {
    id: idx,
    symbol: idx % 3 === 0 ? "♫" : "♪",
    left: `${Math.floor(rand() * 92) + 4}%`,
    top: `${Math.floor(rand() * 80) + 12}%`,
    duration: `${11 + Math.floor(rand() * 9)}s`,
    delay: `${-Math.floor(rand() * 14)}s`,
  };
});

interface LivingConservatoryProps {
  zoomTrigger: number;
  resultCount: number | null;
  spotlightMode?: boolean;
}

export function LivingConservatory({
  zoomTrigger,
  resultCount,
  spotlightMode = false,
}: LivingConservatoryProps) {
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [zooming, setZooming] = useState(false);
  const [streakAngle, setStreakAngle] = useState(0);
  const [streakKey, setStreakKey] = useState(0);
  const zoomTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (zoomTrigger === 0) return;

    setOffset((prev) => {
      const far = CONSERVATORY_DIRECTIONS.filter(
        (d) => Math.hypot(d.x - prev.x, d.y - prev.y) >= 560
      );
      const pool = far.length > 0 ? far : CONSERVATORY_DIRECTIONS;
      const dir = pool[Math.floor(Math.random() * pool.length)];
      setStreakAngle(dir.angle);
      setStreakKey((k) => k + 1);
      return { x: dir.x, y: dir.y };
    });

    setZooming(true);
    if (zoomTimerRef.current) clearTimeout(zoomTimerRef.current);
    zoomTimerRef.current = setTimeout(() => setZooming(false), 520);

    return () => {
      if (zoomTimerRef.current) clearTimeout(zoomTimerRef.current);
    };
  }, [zoomTrigger]);

  const litIds = useMemo(() => {
    const set = new Set<number>();

    const centerRow = Math.max(
      1,
      Math.min(PARLOR_ROWS - 2, Math.round(3 - offset.y / 250))
    );
    const centerCol = Math.max(
      2,
      Math.min(CUBBIES_PER_ROW - 3, Math.round(CUBBIES_PER_ROW / 2 - offset.x / 170))
    );

    if (spotlightMode) {
      const centerCubbies = PARLOR_WALL.flat()
        .filter(
          (c) =>
            Math.abs(c.row - centerRow) <= 1 &&
            Math.abs(c.col - centerCol) <= 1
        )
        .map((c) => c.id);
      if (centerCubbies.length > 0) {
        set.add(centerCubbies[Math.abs(zoomTrigger * 5 + 2) % centerCubbies.length]);
      }
      return set;
    }

    if (!resultCount || resultCount <= 0) return set;

    const visible = PARLOR_WALL.flat()
      .filter(
        (c) =>
          Math.abs(c.row - centerRow) <= 2 &&
          Math.abs(c.col - centerCol) <= 4
      )
      .map((c) => c.id);

    const target = Math.min(
      visible.length,
      Math.max(4, Math.min(14, Math.ceil(resultCount / 6) + 3))
    );
    const rand = seededRandom(3311 + zoomTrigger * 79 + resultCount * 11);
    let guard = 0;
    while (set.size < target && guard < 200) {
      guard++;
      set.add(visible[Math.floor(rand() * visible.length)]);
    }
    return set;
  }, [resultCount, zoomTrigger, spotlightMode, offset.x, offset.y]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] overflow-hidden bg-[#0E1510]"
    >
      {/* Vintage Record & Sheet-Music Listening Parlor Shelves */}
      <div
        className="absolute -inset-[620px] flex flex-col justify-between will-change-transform"
        style={{
          background:
            "repeating-linear-gradient(90deg, #131D16 0px, #131D16 36px, #0F1711 36px, #0F1711 40px)",
          transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${
            zooming ? 0.94 : 1
          })`,
          transition: "transform 960ms cubic-bezier(0.16, 1, 0.3, 1)",
          backfaceVisibility: "hidden",
          contain: "layout style paint",
        }}
      >
        {PARLOR_WALL.map((row, rIdx) => (
          <div
            key={rIdx}
            className="relative flex flex-1 items-end justify-around gap-8 border-b-[14px] border-[#3E2819] bg-[#131C15]/85 px-10 pt-8"
          >
            {/* Wood shelf lip highlight & underside shadow */}
            <div className="absolute inset-x-0 bottom-[-4px] h-[3px] bg-[#634328]/70" />
            <div className="absolute inset-x-0 bottom-[-14px] h-[4px] bg-[#080C09]" />

            {row.map((item) => {
              const isLit = litIds.has(item.id);
              const isSpotlight = isLit && spotlightMode;

              if (item.kind === "record") {
                return (
                  <div
                    key={item.id}
                    className="relative mb-1.5 flex shrink-0 items-center transition-all duration-500"
                    style={{
                      width: "124px",
                      height: "106px",
                      transform: isSpotlight
                        ? "translateY(-10px) scale(1.14)"
                        : isLit
                          ? "translateY(-5px) scale(1.04)"
                          : "none",
                      zIndex: isSpotlight ? 20 : isLit ? 5 : 1,
                    }}
                  >
                    {/* Peeking 78rpm / Vinyl Disc */}
                    <div
                      className="absolute right-0 h-[92px] w-[92px] rounded-full border-2 border-[#2A2A2A] transition-transform duration-500"
                      style={{
                        background:
                          "radial-gradient(circle, #111111 0%, #1E1E1E 35%, #121212 52%, #242424 72%, #0D0D0D 100%)",
                        transform: isLit ? "translateX(14px)" : "translateX(2px)",
                        boxShadow: isLit
                          ? "0 0 28px 6px rgba(244, 196, 78, 0.78)"
                          : "0 4px 10px rgba(0,0,0,0.7)",
                      }}
                    >
                      {/* Center record label */}
                      <div
                        className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#120D0A]"
                        style={{
                          backgroundColor: isLit ? "#F4C44E" : item.labelBg,
                        }}
                      >
                        <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#120D0A]" />
                      </div>
                    </div>

                    {/* Vintage Square Record Jacket */}
                    <div
                      className="relative z-10 h-[102px] w-[98px] border-2 p-2"
                      style={{
                        backgroundColor: isLit ? "#734F1C" : item.sleeveBg,
                        borderColor: isLit ? "#FFF0A8" : "#8A6828",
                        boxShadow: isSpotlight
                          ? "0 0 42px 14px rgba(244, 196, 78, 0.92)"
                          : isLit
                            ? "0 0 24px 6px rgba(244, 196, 78, 0.72)"
                            : "4px 6px 14px rgba(0,0,0,0.7)",
                      }}
                    >
                      <div
                        className="flex h-full w-full flex-col items-center justify-center border"
                        style={{
                          borderColor: isLit ? "#FFF3B0" : item.accent,
                          opacity: isLit ? 1 : 0.78,
                        }}
                      >
                        <span
                          className="font-mono text-lg leading-none"
                          style={{ color: isLit ? "#FFF8D6" : item.accent }}
                        >
                          ♪
                        </span>
                        <div
                          className="mt-2 h-[2px] w-10"
                          style={{ backgroundColor: item.accent }}
                        />
                        <div
                          className="mt-1 h-[2px] w-6 opacity-70"
                          style={{ backgroundColor: item.accent }}
                        />
                      </div>
                    </div>
                  </div>
                );
              }

              // Bound Sheet-Music Folio with 8-bit Musical Staves
              return (
                <div
                  key={item.id}
                  className="relative mb-1.5 flex h-[116px] w-[86px] shrink-0 flex-col justify-between border-2 p-2 transition-all duration-500"
                  style={{
                    backgroundColor: isLit ? "#F6E7C1" : "#D6C5A1",
                    borderColor: isLit ? "#FFF0A8" : "#8A6828",
                    boxShadow: isSpotlight
                      ? "0 0 46px 16px rgba(244, 196, 78, 0.95)"
                      : isLit
                        ? "0 0 26px 8px rgba(244, 196, 78, 0.8)"
                        : "4px 6px 14px rgba(0,0,0,0.72)",
                    transform: isSpotlight
                      ? "translateY(-10px) scale(1.14)"
                      : isLit
                        ? "translateY(-5px) scale(1.04)"
                        : "none",
                    zIndex: isSpotlight ? 20 : isLit ? 5 : 1,
                  }}
                >
                  {/* Top folio header bar */}
                  <div className="h-[3px] w-10 self-center bg-[#3B2618]/75" />
                  {/* 8-bit musical staves */}
                  {[0, 1, 2].map((stave) => (
                    <div key={stave} className="relative space-y-[3px]">
                      <div className="h-[1px] w-full bg-[#3B2618]/55" />
                      <div className="h-[1px] w-full bg-[#3B2618]/55" />
                      <div className="h-[1px] w-full bg-[#3B2618]/55" />
                      <div className="h-[1px] w-full bg-[#3B2618]/55" />
                      <span
                        className="absolute -top-1 text-[9px] text-[#2A1B12]"
                        style={{ left: `${18 + stave * 22}%` }}
                      >
                        ♪
                      </span>
                    </div>
                  ))}
                  <div className="h-[2px] w-8 self-center bg-[#8A6828]/75" />
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Motion-blur speed streaks */}
      {streakKey > 0 && (
        <div
          key={streakKey}
          className="animate-zoom-streak absolute inset-0 z-20"
          style={{
            background: `repeating-linear-gradient(${streakAngle}deg, transparent 0px, transparent 22px, rgba(244, 196, 78, 0.34) 25px, transparent 30px)`,
          }}
        />
      )}

      {/* Warm Emerald-Mahogany Parlor Vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 44%, rgba(16,24,18,0.22) 0%, rgba(12,18,14,0.75) 76%, rgba(6,10,7,0.92) 100%)",
        }}
      />

      {/* Left & Right Warm Brass Parlor Lamps */}
      {[
        { side: "left-4", delay: "0s" },
        { side: "right-4", delay: "0.7s" },
      ].map((lamp) => (
        <div
          key={lamp.side}
          className={`absolute ${lamp.side} top-20 hidden sm:block`}
        >
          <div
            className="animate-candle relative flex flex-col items-center"
            style={{ animationDelay: lamp.delay }}
          >
            <div
              className="h-24 w-24 rounded-full"
              style={{
                background:
                  "radial-gradient(circle, rgba(244,196,78,0.28) 0%, rgba(244,196,78,0.08) 45%, transparent 72%)",
              }}
            />
            <div className="absolute top-6 h-4 w-5 border border-[#F4C44E] bg-[#FFF3B0]/85" />
            <div className="absolute top-10 h-6 w-2 bg-[#9C7828]" />
            <div className="absolute top-16 h-2 w-7 bg-[#3E2819] ring-1 ring-[#9C7828]" />
          </div>
        </div>
      ))}

      {/* Drifting golden musical notes */}
      {FLOATING_NOTES.map((note) => (
        <span
          key={note.id}
          className="animate-dust absolute font-mono text-sm text-[#F4C44E]/50"
          style={
            {
              left: note.left,
              top: note.top,
              "--dust-duration": note.duration,
              "--dust-delay": note.delay,
            } as React.CSSProperties
          }
        >
          {note.symbol}
        </span>
      ))}
    </div>
  );
}
