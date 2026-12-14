"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type ConservatoryRoom = "recordings" | "scores";

// Horizontal slot index in the 300vw Conservatory hall:
// 0 = Listening Parlor (Recordings)
// 1 = Connecting Brass-Lit Archway Corridor (mounted only during flight)
// 2 = Archival Folio Cabinets (Sheet Music)
const ROOM_SLOT_INDEX: Record<ConservatoryRoom, number> = {
  recordings: 0,
  scores: 2,
};

interface RecordCubbySpec {
  id: number;
  row: number;
  col: number;
  sleeveBg: string;
  labelBg: string;
  accent: string;
}

interface DrawerSpec {
  id: number;
  row: number;
  col: number;
  woodBg: string;
  code: string;
}

const SLEEVE_PALETTES: Array<{
  sleeveBg: string;
  labelBg: string;
  accent: string;
}> = [
  { sleeveBg: "#5B2125", labelBg: "#D4A43A", accent: "#F4C44E" },
  { sleeveBg: "#1F4435", labelBg: "#C9963A", accent: "#E6C16E" },
  { sleeveBg: "#21324D", labelBg: "#D4A43A", accent: "#F2D17B" },
  { sleeveBg: "#4B2846", labelBg: "#C48B3B", accent: "#E8C06A" },
  { sleeveBg: "#634320", labelBg: "#9E2A2B", accent: "#F4C44E" },
  { sleeveBg: "#3B281E", labelBg: "#B88C38", accent: "#E6BA55" },
];

const DRAWER_WOODS = ["#3A2316", "#331F14", "#402719", "#2E1C12"];
const DRAWER_CODES = [
  "OP.I",
  "BWV",
  "K.V.",
  "SON.",
  "NOCT",
  "ETUD",
  "PREL",
  "VALS",
  "SYMP",
  "CHAM",
  "FUG.",
  "ARIA",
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

function generateParlorRecords(): RecordCubbySpec[][] {
  const rand = seededRandom(73915);
  const rows: RecordCubbySpec[][] = [];
  let id = 0;
  for (let r = 0; r < PARLOR_ROWS; r++) {
    const row: RecordCubbySpec[] = [];
    for (let c = 0; c < CUBBIES_PER_ROW; c++) {
      const pal = SLEEVE_PALETTES[Math.floor(rand() * SLEEVE_PALETTES.length)];
      row.push({
        id: id++,
        row: r,
        col: c,
        sleeveBg: pal.sleeveBg,
        labelBg: pal.labelBg,
        accent: pal.accent,
      });
    }
    rows.push(row);
  }
  return rows;
}

const CABINET_ROWS = 8;
const DRAWERS_PER_ROW = 14;

function generateFolioCabinets(): DrawerSpec[][] {
  const rand = seededRandom(91823);
  const rows: DrawerSpec[][] = [];
  let id = 0;
  for (let r = 0; r < CABINET_ROWS; r++) {
    const row: DrawerSpec[] = [];
    for (let c = 0; c < DRAWERS_PER_ROW; c++) {
      row.push({
        id: id++,
        row: r,
        col: c,
        woodBg: DRAWER_WOODS[Math.floor(rand() * DRAWER_WOODS.length)],
        code: DRAWER_CODES[(r * 5 + c) % DRAWER_CODES.length],
      });
    }
    rows.push(row);
  }
  return rows;
}

const PARLOR_WALL = generateParlorRecords();
const CABINET_WALL = generateFolioCabinets();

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

/** Connecting 100vw Conservatory Corridor passed during horizontal camera travel */
function ConservatoryCorridor() {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#111510]">
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg, #131D16 0%, #241911 50%, #1C130D 100%)",
        }}
      />
      {/* Tall paneled archway pillars */}
      <div
        className="absolute inset-0 opacity-70"
        style={{
          background:
            "repeating-linear-gradient(90deg, transparent 0px, transparent 150px, #2F1D13 150px, #2F1D13 182px, #0D0907 182px, #0D0907 188px)",
        }}
      />
      {/* Warm brass corridor sconces */}
      {[28, 72].map((pct) => (
        <div
          key={pct}
          className="absolute top-[30%] flex flex-col items-center"
          style={{ left: `${pct}%`, transform: "translateX(-50%)" }}
        >
          <div
            className="h-28 w-28 rounded-full"
            style={{
              background:
                "radial-gradient(circle, rgba(244,196,78,0.34) 0%, rgba(244,196,78,0.08) 48%, transparent 74%)",
            }}
          />
          <div className="-mt-18 h-5 w-4 border border-[#F4C44E] bg-[#FFF3B0]/85" />
        </div>
      ))}
    </div>
  );
}

/** Room 1: Vintage 78rpm Record Listening Parlor */
function ListeningParlorRoom({
  offset,
  zooming,
  litIds,
  spotlightMode,
}: {
  offset: { x: number; y: number };
  zooming: boolean;
  litIds: Set<number>;
  spotlightMode: boolean;
}) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0E1510]">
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
            <div className="absolute inset-x-0 bottom-[-4px] h-[3px] bg-[#634328]/70" />
            <div className="absolute inset-x-0 bottom-[-14px] h-[4px] bg-[#080C09]" />

            {row.map((item) => {
              const isLit = litIds.has(item.id);
              const isSpotlight = isLit && spotlightMode;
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
                      transform: isLit ? "translateX(15px)" : "translateX(2px)",
                      boxShadow: isLit
                        ? "0 0 28px 6px rgba(244, 196, 78, 0.78)"
                        : "0 4px 10px rgba(0,0,0,0.7)",
                    }}
                  >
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
            })}
          </div>
        ))}
      </div>

      {/* Vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 44%, rgba(16,24,18,0.22) 0%, rgba(12,18,14,0.75) 76%, rgba(6,10,7,0.92) 100%)",
        }}
      />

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

/** Room 2: Archival Folio Cabinets — drawers physically slide open & illuminate inside! */
function ArchivalFolioCabinetsRoom({
  offset,
  zooming,
  litIds,
  spotlightMode,
}: {
  offset: { x: number; y: number };
  zooming: boolean;
  litIds: Set<number>;
  spotlightMode: boolean;
}) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#120C08]">
      <div
        className="absolute -inset-[620px] flex flex-col justify-around gap-5 bg-[#19100B] px-10 py-8 will-change-transform"
        style={{
          transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${
            zooming ? 0.94 : 1
          })`,
          transition: "transform 960ms cubic-bezier(0.16, 1, 0.3, 1)",
          backfaceVisibility: "hidden",
          contain: "layout style paint",
        }}
      >
        {CABINET_WALL.map((row, rIdx) => (
          <div
            key={rIdx}
            className="flex flex-1 items-center justify-around gap-5 border-b-4 border-[#2D1C12] pb-3"
          >
            {row.map((drawer) => {
              const isOpen = litIds.has(drawer.id);
              const isSpotlight = isOpen && spotlightMode;

              return (
                <div
                  key={drawer.id}
                  className="relative h-[86px] w-[156px] shrink-0 overflow-visible border-2 border-[#120A06] bg-[#0B0705]"
                  style={{
                    zIndex: isSpotlight ? 25 : isOpen ? 10 : 1,
                  }}
                >
                  {/* Illuminated Cabinet Interior Cavity (revealed as the drawer slides open!) */}
                  <div
                    className="absolute inset-0 flex flex-col items-center justify-start overflow-hidden px-3 pt-1.5 transition-opacity duration-500"
                    style={{
                      opacity: isOpen ? 1 : 0,
                      background: isSpotlight
                        ? "radial-gradient(ellipse at 50% 35%, #FFF8D6 0%, #F4C44E 55%, #8A5E18 100%)"
                        : "radial-gradient(ellipse at 50% 35%, #FFF3B8 0%, #E0A83A 58%, #634212 100%)",
                      boxShadow: isSpotlight
                        ? "inset 0 0 24px rgba(255,255,255,0.85), 0 0 46px 14px rgba(244,196,78,0.92)"
                        : "inset 0 0 18px rgba(255,243,176,0.65), 0 0 26px 6px rgba(244,196,78,0.72)",
                    }}
                  >
                    {/* Crisp 8-bit Parchment Sheet-Music Stack inside the open drawer */}
                    <div className="w-full border border-[#9C7828] bg-[#FAF0D7] px-2 py-1 shadow-sm">
                      <div className="space-y-[2.5px]">
                        <div className="h-[1px] w-full bg-[#3B2618]/65" />
                        <div className="h-[1px] w-full bg-[#3B2618]/65" />
                        <div className="h-[1px] w-full bg-[#3B2618]/65" />
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[8px] font-bold text-[#2A1B12]">
                        <span>𝄞 ♪ ♫</span>
                        <span className="font-mono text-[7px]">{drawer.code}</span>
                      </div>
                    </div>
                  </div>

                  {/* Sliding Walnut Drawer Front */}
                  <div
                    className="relative flex h-full w-full flex-col items-center justify-between border-2 px-3 py-2 transition-transform duration-700"
                    style={{
                      backgroundColor: drawer.woodBg,
                      borderColor: isOpen ? "#F4C44E" : "#5C3D28",
                      transform: isSpotlight
                        ? "translateY(40px) scale(1.06)"
                        : isOpen
                          ? "translateY(34px) scale(1.03)"
                          : "translateY(0px)",
                      boxShadow: isOpen
                        ? "0 14px 26px rgba(0,0,0,0.9), 0 0 18px rgba(244,196,78,0.45)"
                        : "inset 0 2px 0 rgba(255,255,255,0.08), inset 0 -3px 0 rgba(0,0,0,0.45)",
                    }}
                  >
                    {/* Brass Card-Catalog Label Plate */}
                    <div className="border border-[#9C7828] bg-[#1C120B] px-2.5 py-0.5 font-mono text-[9px] tracking-widest text-[#F4C44E]">
                      {drawer.code}
                    </div>

                    {/* Brass Drawer Pull Handle */}
                    <div className="flex flex-col items-center">
                      <div className="h-2.5 w-11 rounded-b-sm border-2 border-[#D4A43A] border-t-0 bg-[#1A100A]" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Warm Archive Vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 44%, rgba(24,16,11,0.22) 0%, rgba(16,11,8,0.75) 76%, rgba(9,6,4,0.92) 100%)",
        }}
      />

      {/* Brass Archive Lamps */}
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
    </div>
  );
}

interface LivingConservatoryProps {
  room?: ConservatoryRoom;
  zoomTrigger: number;
  resultCount: number | null;
  spotlightMode?: boolean;
}

export function LivingConservatory({
  room = "recordings",
  zoomTrigger,
  resultCount,
  spotlightMode = false,
}: LivingConservatoryProps) {
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [zooming, setZooming] = useState(false);
  const [streakAngle, setStreakAngle] = useState(0);
  const [streakKey, setStreakKey] = useState(0);
  const [settledRoom, setSettledRoom] = useState<ConservatoryRoom>(room);

  const travelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const zoomTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const traveling = settledRoom !== room;

  // Horizontal physical camera glide across 200vw between Listening Parlor <-> Archival Folio Cabinets
  useEffect(() => {
    if (settledRoom === room) return;

    const rafId = requestAnimationFrame(() => {
      setStreakAngle(0); // Horizontal motion streaks!
      setStreakKey((k) => k + 1);
    });

    if (travelTimerRef.current) clearTimeout(travelTimerRef.current);
    travelTimerRef.current = setTimeout(() => {
      setSettledRoom(room);
    }, 1150);

    return () => {
      cancelAnimationFrame(rafId);
      if (travelTimerRef.current) clearTimeout(travelTimerRef.current);
    };
  }, [room, settledRoom]);

  // Long-distance 8-direction search sweep
  useEffect(() => {
    if (zoomTrigger === 0) return;

    const rafId = requestAnimationFrame(() => {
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
    });

    if (zoomTimerRef.current) clearTimeout(zoomTimerRef.current);
    zoomTimerRef.current = setTimeout(() => setZooming(false), 520);

    return () => {
      cancelAnimationFrame(rafId);
      if (zoomTimerRef.current) clearTimeout(zoomTimerRef.current);
    };
  }, [zoomTrigger]);

  // Compute lit/opened items centered around the visible viewport
  const litIds = useMemo(() => {
    const set = new Set<number>();
    const isScores = room === "scores";
    const rows = isScores ? CABINET_ROWS : PARLOR_ROWS;
    const cols = isScores ? DRAWERS_PER_ROW : CUBBIES_PER_ROW;
    const wall = isScores ? CABINET_WALL : PARLOR_WALL;

    const centerRow = Math.max(
      1,
      Math.min(rows - 2, Math.round(rows / 2 - offset.y / 230))
    );
    const centerCol = Math.max(
      2,
      Math.min(cols - 3, Math.round(cols / 2 - offset.x / 170))
    );

    if (spotlightMode) {
      const centerItems = wall
        .flat()
        .filter(
          (item) =>
            Math.abs(item.row - centerRow) <= 1 &&
            Math.abs(item.col - centerCol) <= 1
        )
        .map((item) => item.id);
      if (centerItems.length > 0) {
        set.add(
          centerItems[Math.abs(zoomTrigger * 5 + 2) % centerItems.length]
        );
      }
      return set;
    }

    if (!resultCount || resultCount <= 0) return set;

    const visible = wall
      .flat()
      .filter(
        (item) =>
          Math.abs(item.row - centerRow) <= 2 &&
          Math.abs(item.col - centerCol) <= 3
      )
      .map((item) => item.id);

    const target = Math.min(
      visible.length,
      Math.max(4, Math.min(12, Math.ceil(resultCount / 6) + 3))
    );
    const rand = seededRandom(3311 + zoomTrigger * 79 + resultCount * 11);
    let guard = 0;
    while (set.size < target && guard < 200) {
      guard++;
      set.add(visible[Math.floor(rand() * visible.length)]);
    }
    return set;
  }, [room, resultCount, zoomTrigger, spotlightMode, offset.x, offset.y]);

  const activeSlot = ROOM_SLOT_INDEX[room];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] overflow-hidden bg-[#0E1510]"
    >
      {/* Horizontal 300vw Conservatory Hall: physical sideways glide between Parlor & Folio Cabinets */}
      <div
        className="flex h-full w-[300vw] will-change-transform"
        style={{
          transform: `translate3d(${-activeSlot * 100}vw, 0, 0)`,
          transition: "transform 1100ms cubic-bezier(0.22, 1, 0.36, 1)",
          backfaceVisibility: "hidden",
        }}
      >
        {/* Slot 0 (0vw): Listening Parlor (Recordings) */}
        <div className="relative h-full w-[100vw] shrink-0 overflow-hidden">
          {(traveling || room === "recordings") && (
            <ListeningParlorRoom
              offset={room === "recordings" ? offset : { x: 0, y: 0 }}
              zooming={room === "recordings" && zooming}
              litIds={room === "recordings" ? litIds : new Set()}
              spotlightMode={room === "recordings" && spotlightMode}
            />
          )}
        </div>

        {/* Slot 1 (100vw): Connecting Conservatory Corridor (mounted only during flight) */}
        <div className="relative h-full w-[100vw] shrink-0 overflow-hidden">
          {traveling && <ConservatoryCorridor />}
        </div>

        {/* Slot 2 (200vw): Archival Folio Cabinets (Sheet Music) */}
        <div className="relative h-full w-[100vw] shrink-0 overflow-hidden">
          {(traveling || room === "scores") && (
            <ArchivalFolioCabinetsRoom
              offset={room === "scores" ? offset : { x: 0, y: 0 }}
              zooming={room === "scores" && zooming}
              litIds={room === "scores" ? litIds : new Set()}
              spotlightMode={room === "scores" && spotlightMode}
            />
          )}
        </div>
      </div>

      {/* Motion-blur speed streaks */}
      {streakKey > 0 && (
        <div
          key={streakKey}
          className="animate-zoom-streak absolute inset-0 z-30"
          style={{
            background: `repeating-linear-gradient(${streakAngle}deg, transparent 0px, transparent 22px, rgba(244, 196, 78, 0.36) 25px, transparent 30px)`,
          }}
        />
      )}
    </div>
  );
}
