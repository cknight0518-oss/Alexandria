"use client";

import { useEffect, useMemo, useRef, useState } from "react";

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

const PIPE_COUNT = 54;
const ORGAN_PIPES = Array.from({ length: PIPE_COUNT }, (_, idx) => {
  const wave = Math.sin((idx / PIPE_COUNT) * Math.PI * 6);
  const heightPct = 36 + Math.round(((wave + 1) / 2) * 52);
  return { id: idx, heightPct };
});

const FLOATING_NOTES = Array.from({ length: 16 }, (_, idx) => {
  const rand = seededRandom(61209 + idx * 83);
  return {
    id: idx,
    symbol: idx % 3 === 0 ? "♫" : idx % 2 === 0 ? "♪" : "𝄞",
    left: `${Math.floor(rand() * 92) + 4}%`,
    top: `${Math.floor(rand() * 80) + 12}%`,
    duration: `${10 + Math.floor(rand() * 9)}s`,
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

  const litPipes = useMemo(() => {
    const set = new Set<number>();
    if (spotlightMode) {
      const mid = Math.floor(PIPE_COUNT / 2);
      for (let i = mid - 3; i <= mid + 3; i++) set.add(i);
      return set;
    }
    if (!resultCount || resultCount <= 0) return set;
    const count = Math.min(20, Math.max(5, Math.ceil(resultCount / 3)));
    const rand = seededRandom(3311 + zoomTrigger * 79 + resultCount * 11);
    for (let i = 0; i < count; i++) {
      set.add(Math.floor(rand() * PIPE_COUNT));
    }
    return set;
  }, [resultCount, zoomTrigger, spotlightMode]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] overflow-hidden bg-[#101410]"
    >
      {/* Vast Conservatory Hall: Warm Forest-Emerald Wood & Golden Brass Pipe Organ + Score Racks */}
      <div
        className="absolute -inset-[620px] flex flex-col justify-between will-change-transform"
        style={{
          background:
            "repeating-linear-gradient(90deg, #161F18 0px, #161F18 42px, #111913 42px, #111913 46px)",
          transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${
            zooming ? 0.94 : 1
          })`,
          transition: "transform 960ms cubic-bezier(0.16, 1, 0.3, 1)",
          backfaceVisibility: "hidden",
          contain: "layout style paint",
        }}
      >
        {[0, 1, 2, 3].map((tier) => (
          <div
            key={tier}
            className="relative flex flex-1 items-end justify-around gap-1.5 border-b-[16px] border-[#3B2B1A] px-10 pt-10"
          >
            {/* Brass pipe organ ranks & glowing sheet-music folios */}
            {ORGAN_PIPES.map((pipe) => {
              const isLit = litPipes.has(pipe.id);
              return (
                <div
                  key={`${tier}-${pipe.id}`}
                  className="relative flex-1 rounded-t-sm transition-all duration-500"
                  style={{
                    height: `${pipe.heightPct}%`,
                    background: isLit
                      ? "linear-gradient(90deg, #9C7828 0%, #FFF0A8 45%, #D4A43A 100%)"
                      : "linear-gradient(90deg, #3D311E 0%, #7C6335 45%, #2B2214 100%)",
                    boxShadow: isLit
                      ? "0 0 28px 6px rgba(244, 196, 78, 0.72)"
                      : "none",
                    borderTop: "2px solid rgba(244,196,78,0.45)",
                  }}
                >
                  <div className="absolute inset-x-[2px] bottom-[22%] h-[3px] bg-[#120D0A]/55" />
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

      {/* Conservatory Vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 44%, rgba(16,22,17,0.22) 0%, rgba(12,17,13,0.75) 76%, rgba(6,10,7,0.92) 100%)",
        }}
      />

      {/* Drifting 8-bit musical notes */}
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
