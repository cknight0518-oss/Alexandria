"use client";

import { useEffect, useMemo, useRef, useState } from "react";

interface FrameSpec {
  id: number;
  row: number;
  col: number;
  width: number;
  height: number;
  sky: string;
  mid: string;
  accent: string;
  style: "landscape" | "portrait" | "nocturne" | "still";
}

const FRAME_PALETTES: Array<{
  sky: string;
  mid: string;
  accent: string;
  style: FrameSpec["style"];
}> = [
  { sky: "#2B3D5E", mid: "#1F4238", accent: "#E6C16E", style: "landscape" },
  { sky: "#181C38", mid: "#2C2042", accent: "#F4C44E", style: "nocturne" },
  { sky: "#3E2A22", mid: "#633827", accent: "#E8C690", style: "portrait" },
  { sky: "#2A3E36", mid: "#4D3222", accent: "#D4A43A", style: "still" },
  { sky: "#4D343E", mid: "#27243D", accent: "#F0B973", style: "landscape" },
  { sky: "#1E2D3D", mid: "#17222E", accent: "#9CD5E8", style: "nocturne" },
];

const GALLERY_DIRECTIONS: Array<{ x: number; y: number; angle: number }> = [
  { x: 0, y: -520, angle: 90 },
  { x: 520, y: -420, angle: 135 },
  { x: 600, y: 0, angle: 0 },
  { x: 520, y: 420, angle: 45 },
  { x: 0, y: 520, angle: 90 },
  { x: -520, y: 420, angle: 135 },
  { x: -600, y: 0, angle: 0 },
  { x: -520, y: -420, angle: 45 },
];

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const GALLERY_ROWS = 7;
const FRAMES_PER_ROW = 16;

function generateGalleryWall(): FrameSpec[][] {
  const rand = seededRandom(88421);
  const rows: FrameSpec[][] = [];
  let id = 0;

  for (let r = 0; r < GALLERY_ROWS; r++) {
    const row: FrameSpec[] = [];
    for (let c = 0; c < FRAMES_PER_ROW; c++) {
      const pal = FRAME_PALETTES[Math.floor(rand() * FRAME_PALETTES.length)];
      const isWide = rand() > 0.45;
      row.push({
        id: id++,
        row: r,
        col: c,
        width: isWide ? 148 + Math.floor(rand() * 38) : 104 + Math.floor(rand() * 26),
        height: isWide ? 106 + Math.floor(rand() * 24) : 138 + Math.floor(rand() * 28),
        sky: pal.sky,
        mid: pal.mid,
        accent: pal.accent,
        style: pal.style,
      });
    }
    rows.push(row);
  }
  return rows;
}

const GALLERY_WALL = generateGalleryWall();

const DUST_MOTES = Array.from({ length: 12 }, (_, idx) => {
  const rand = seededRandom(7701 + idx * 59);
  return {
    id: idx,
    left: `${Math.floor(rand() * 94) + 3}%`,
    top: `${Math.floor(rand() * 82) + 12}%`,
    size: rand() > 0.5 ? 4 : 3,
    duration: `${13 + Math.floor(rand() * 8)}s`,
    delay: `${-Math.floor(rand() * 14)}s`,
  };
});

interface LivingGalleryProps {
  zoomTrigger: number;
  resultCount: number | null;
  spotlightMode?: boolean;
}

export function LivingGallery({
  zoomTrigger,
  resultCount,
  spotlightMode = false,
}: LivingGalleryProps) {
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [zooming, setZooming] = useState(false);
  const [streakAngle, setStreakAngle] = useState(0);
  const [streakKey, setStreakKey] = useState(0);
  const zoomTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (zoomTrigger === 0) return;

    const rafId = requestAnimationFrame(() => {
      setOffset((prev) => {
        const far = GALLERY_DIRECTIONS.filter(
          (d) => Math.hypot(d.x - prev.x, d.y - prev.y) >= 620
        );
        const pool = far.length > 0 ? far : GALLERY_DIRECTIONS;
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

  const litIds = useMemo(() => {
    const set = new Set<number>();

    const centerRow = Math.max(
      1,
      Math.min(GALLERY_ROWS - 2, Math.round(3 - offset.y / 280))
    );
    const centerCol = Math.max(
      2,
      Math.min(FRAMES_PER_ROW - 3, Math.round(FRAMES_PER_ROW / 2 - offset.x / 180))
    );

    if (spotlightMode) {
      const centerFrames = GALLERY_WALL.flat()
        .filter(
          (f) =>
            Math.abs(f.row - centerRow) <= 1 &&
            Math.abs(f.col - centerCol) <= 1
        )
        .map((f) => f.id);
      if (centerFrames.length > 0) {
        set.add(centerFrames[Math.abs(zoomTrigger * 5 + 1) % centerFrames.length]);
      }
      return set;
    }

    if (!resultCount || resultCount <= 0) return set;

    const visible = GALLERY_WALL.flat()
      .filter(
        (f) =>
          Math.abs(f.row - centerRow) <= 2 &&
          Math.abs(f.col - centerCol) <= 4
      )
      .map((f) => f.id);

    const target = Math.min(
      visible.length,
      Math.max(4, Math.min(14, Math.ceil(resultCount / 10) + 3))
    );
    const rand = seededRandom(4409 + zoomTrigger * 83 + resultCount * 17);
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
      className="pointer-events-none fixed inset-0 z-[1] overflow-hidden bg-[#18070B]"
    >
      {/* Vast crimson-velvet gallery wall with ornate gold-framed pixel canvases */}
      <div
        className="absolute -inset-[680px] flex flex-col justify-around gap-10 px-12 py-10 will-change-transform"
        style={{
          background:
            "repeating-linear-gradient(90deg, #270B12 0px, #270B12 28px, #21080E 28px, #21080E 56px)",
          transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${
            zooming ? 0.94 : 1
          })`,
          transition: "transform 960ms cubic-bezier(0.16, 1, 0.3, 1)",
          backfaceVisibility: "hidden",
          contain: "layout style paint",
        }}
      >
        {GALLERY_WALL.map((row, rIdx) => (
          <div
            key={rIdx}
            className="flex items-center justify-around gap-12 border-b-2 border-[#471923]/60 pb-6"
          >
            {row.map((frame) => {
              const isLit = litIds.has(frame.id);
              const isSpotlight = isLit && spotlightMode;
              return (
                <div
                  key={frame.id}
                  className="relative shrink-0 p-[7px] transition-all duration-700"
                  style={{
                    width: `${frame.width}px`,
                    height: `${frame.height}px`,
                    background: isSpotlight
                      ? "linear-gradient(135deg, #FFFDF0 0%, #F4C44E 50%, #D4A43A 100%)"
                      : isLit
                        ? "linear-gradient(135deg, #FFF0A8 0%, #D4A43A 50%, #9C7828 100%)"
                        : "linear-gradient(135deg, #B58A34 0%, #7C5B1D 55%, #4A330F 100%)",
                    boxShadow: isSpotlight
                      ? "0 0 65px 24px rgba(244, 196, 78, 0.95), 0 0 110px 36px rgba(255, 243, 176, 0.75)"
                      : isLit
                        ? "0 0 36px 10px rgba(244, 196, 78, 0.72), 0 12px 24px rgba(0,0,0,0.8)"
                        : "0 10px 22px rgba(0,0,0,0.75)",
                    transform: isSpotlight
                      ? "translateY(-10px) scale(1.16)"
                      : isLit
                        ? "translateY(-4px) scale(1.04)"
                        : "none",
                    zIndex: isSpotlight ? 25 : isLit ? 5 : 1,
                  }}
                >
                  {/* Brass gallery placard light cone */}
                  <div
                    className="absolute -top-3 left-1/2 h-1.5 w-10 -translate-x-1/2"
                    style={{
                      backgroundColor: isLit ? "#FFF3B0" : "#8A6824",
                    }}
                  />
                  {/* Inner canvas mat & pixel painting */}
                  <div
                    className="relative h-full w-full overflow-hidden border-2 border-[#1C100C]"
                    style={{ backgroundColor: frame.sky }}
                  >
                    <div
                      className="absolute inset-x-0 bottom-0 h-[44%]"
                      style={{ backgroundColor: frame.mid }}
                    />
                    {frame.style === "nocturne" && (
                      <div
                        className="absolute right-4 top-3 h-3 w-3"
                        style={{ backgroundColor: frame.accent }}
                      />
                    )}
                    {frame.style === "portrait" && (
                      <div
                        className="absolute left-1/2 top-1/2 h-10 w-8 -translate-x-1/2 -translate-y-1/2 opacity-75"
                        style={{ backgroundColor: frame.accent }}
                      />
                    )}
                    {frame.style === "still" && (
                      <div
                        className="absolute bottom-4 left-1/2 h-6 w-6 -translate-x-1/2 opacity-80"
                        style={{ backgroundColor: frame.accent }}
                      />
                    )}
                  </div>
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

      {/* Museum vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 44%, rgba(24,7,11,0.22) 0%, rgba(18,5,9,0.74) 76%, rgba(10,3,5,0.92) 100%)",
        }}
      />

      {/* Drifting golden dust motes */}
      {DUST_MOTES.map((mote) => (
        <span
          key={mote.id}
          className="animate-dust absolute bg-[#F4C44E]/45"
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
