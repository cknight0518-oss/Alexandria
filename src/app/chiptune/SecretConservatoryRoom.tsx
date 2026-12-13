"use client";

import { useMemo, type RefObject } from "react";

export type ConsoleThemeId = "phosphor" | "gameboy" | "virtualboy" | "outrun";

export interface ConsolePalette {
  id: ConsoleThemeId;
  label: string;
  primary: string;
  secondary: string;
  tertiary: string;
  peak: string;
  primaryRgb: string;
  secondaryRgb: string;
  bgRadial: string;
  floorBg: string;
  pillarBg: string;
}

export const CONSOLE_THEMES: Record<ConsoleThemeId, ConsolePalette> = {
  phosphor: {
    id: "phosphor",
    label: "PHOSPHOR",
    primary: "#5EEAD4",
    secondary: "#F4C44E",
    tertiary: "#A78BFA",
    peak: "#FEF9C3",
    primaryRgb: "94, 234, 212",
    secondaryRgb: "244, 196, 78",
    bgRadial:
      "radial-gradient(ellipse at 50% 42%, rgba(22, 78, 70, 0.46) 0%, rgba(14, 16, 22, 0.93) 58%, #050609 100%)",
    floorBg: "from-[#13100E] to-[#060709]",
    pillarBg: "#132926",
  },
  gameboy: {
    id: "gameboy",
    label: "DMG-01",
    primary: "#9BBC0F",
    secondary: "#8BAC0F",
    tertiary: "#CADC9F",
    peak: "#E0F8D0",
    primaryRgb: "155, 188, 15",
    secondaryRgb: "139, 172, 15",
    bgRadial:
      "radial-gradient(ellipse at 50% 42%, rgba(48, 98, 48, 0.58) 0%, rgba(15, 56, 15, 0.94) 58%, #081C08 100%)",
    floorBg: "from-[#0F380F] to-[#071B07]",
    pillarBg: "#1E461E",
  },
  virtualboy: {
    id: "virtualboy",
    label: "V-BOY",
    primary: "#FF2E2E",
    secondary: "#FF7849",
    tertiary: "#B91C1C",
    peak: "#FFD6D6",
    primaryRgb: "255, 46, 46",
    secondaryRgb: "255, 120, 73",
    bgRadial:
      "radial-gradient(ellipse at 50% 42%, rgba(120, 12, 12, 0.5) 0%, rgba(24, 4, 4, 0.96) 58%, #080000 100%)",
    floorBg: "from-[#1A0404] to-[#060000]",
    pillarBg: "#2B0808",
  },
  outrun: {
    id: "outrun",
    label: "OUTRUN '84",
    primary: "#F472B6",
    secondary: "#22D3EE",
    tertiary: "#C084FC",
    peak: "#FDF4FF",
    primaryRgb: "244, 114, 182",
    secondaryRgb: "34, 211, 238",
    bgRadial:
      "radial-gradient(ellipse at 50% 42%, rgba(88, 28, 135, 0.5) 0%, rgba(18, 8, 36, 0.94) 58%, #070312 100%)",
    floorBg: "from-[#19092B] to-[#070210]",
    pillarBg: "#2A0F3B",
  },
};

export const BOSS_PALETTE: ConsolePalette = {
  id: "virtualboy",
  label: "BOSS",
  primary: "#FF3B30",
  secondary: "#FACC15",
  tertiary: "#FB7185",
  peak: "#FFFBEB",
  primaryRgb: "255, 59, 48",
  secondaryRgb: "250, 204, 21",
  bgRadial:
    "radial-gradient(ellipse at 50% 42%, rgba(140, 18, 22, 0.56) 0%, rgba(26, 7, 10, 0.95) 58%, #090203 100%)",
  floorBg: "from-[#1F0709] to-[#080102]",
  pillarBg: "#330B0D",
};

interface SecretConservatoryRoomProps {
  awakened: boolean;
  isPlaying: boolean;
  themeId: ConsoleThemeId;
  bossMode: boolean;
  roomRef?: RefObject<HTMLDivElement | null>;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const DUST_MOTES = Array.from({ length: 28 }, (_, idx) => {
  const rand = seededRandom(40911 + idx * 97);
  return {
    id: idx,
    left: `${Math.floor(rand() * 94) + 3}%`,
    top: `${Math.floor(rand() * 88) + 6}%`,
    size: rand() > 0.65 ? 3 : 2,
    duration: `${11 + Math.floor(rand() * 14)}s`,
    delay: `${-Math.floor(rand() * 18)}s`,
    opacity: 0.22 + rand() * 0.42,
  };
});

const AWAKENED_NOTES = Array.from({ length: 16 }, (_, idx) => {
  const rand = seededRandom(88123 + idx * 71);
  return {
    id: idx,
    symbol:
      idx % 4 === 0 ? "♫" : idx % 4 === 1 ? "♪" : idx % 4 === 2 ? "◈" : "✦",
    left: `${8 + Math.floor(rand() * 84)}%`,
    top: `${22 + Math.floor(rand() * 58)}%`,
    duration: `${6 + Math.floor(rand() * 7)}s`,
    delay: `${-Math.floor(rand() * 11)}s`,
    slot: idx % 3,
  };
});

interface DigitizingSconceProps {
  awakened: boolean;
  isPlaying: boolean;
  palette: ConsolePalette;
  delay?: string;
}

function DigitizingSconce({
  awakened,
  isPlaying,
  palette,
  delay = "0s",
}: DigitizingSconceProps) {
  return (
    <div className="relative flex flex-col items-center">
      {/* Dormant: Smooth Warm Amber Candlelight Pool */}
      <div
        className={`animate-candle pointer-events-none absolute -top-24 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full blur-2xl transition-opacity duration-1000 sm:h-72 sm:w-72 ${
          awakened ? "opacity-0" : "opacity-100"
        }`}
        style={{
          animationDelay: delay,
          background:
            "radial-gradient(circle, rgba(244, 196, 78, 0.34) 0%, rgba(196, 118, 38, 0.14) 42%, transparent 72%)",
        }}
      />

      {/* Awakened: Digitized Pixel-Stepped Light Field + Scanline Halo */}
      <div
        className={`pointer-events-none absolute -top-24 left-1/2 h-56 w-56 -translate-x-1/2 transition-opacity duration-1000 sm:h-72 sm:w-72 ${
          awakened ? "opacity-100" : "opacity-0"
        }`}
        style={{
          opacity: awakened
            ? "calc(0.55 + var(--room-energy, 0) * 0.45)"
            : 0,
        }}
      >
        <div
          className="absolute inset-4 border"
          style={{
            borderColor: `rgba(${palette.primaryRgb}, 0.25)`,
            background: `radial-gradient(circle, rgba(${palette.primaryRgb}, 0.3) 0%, rgba(${palette.secondaryRgb}, 0.1) 45%, transparent 72%)`,
            maskImage:
              "repeating-linear-gradient(to bottom, #000 0px, #000 3px, transparent 3px, transparent 5px)",
            WebkitMaskImage:
              "repeating-linear-gradient(to bottom, #000 0px, #000 3px, transparent 3px, transparent 5px)",
          }}
        />
        <div
          className="absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rotate-45 border"
          style={{
            borderColor: `rgba(${palette.primaryRgb}, 0.4)`,
            backgroundColor: `rgba(${palette.primaryRgb}, 0.1)`,
            boxShadow: `0 0 24px rgba(${palette.primaryRgb}, 0.38)`,
          }}
        />
      </div>

      {/* Rising Pixel Sparks (only when digitized) */}
      {awakened && (
        <div className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2">
          <span
            className="rf-anim absolute -left-2 top-2 h-1.5 w-1.5"
            style={{
              backgroundColor: palette.primary,
              animationName: "pixelSparkRise",
              animationDuration: isPlaying ? "1.4s" : "2.8s",
              animationTimingFunction: "steps(6)",
              animationIterationCount: "infinite",
              animationDelay: delay,
            }}
          />
          <span
            className="rf-anim absolute left-1.5 top-4 h-1 w-1"
            style={{
              backgroundColor: palette.peak,
              animationName: "pixelSparkRise",
              animationDuration: isPlaying ? "1.8s" : "3.2s",
              animationTimingFunction: "steps(6)",
              animationIterationCount: "infinite",
              animationDelay: "-0.7s",
            }}
          />
        </div>
      )}

      {/* Flame: Morphs from warm organic candle flame -> 8-bit pixelated flame */}
      <div className="relative flex h-7 w-6 items-end justify-center">
        <div
          className={`animate-candle absolute bottom-0 flex flex-col items-center transition-opacity duration-700 ${
            awakened ? "opacity-0" : "opacity-100"
          }`}
          style={{ animationDelay: delay }}
        >
          <div className="h-5 w-3 rounded-t-full rounded-b-sm bg-gradient-to-t from-[#E07A22] via-[#F4C44E] to-[#FFF7D6] shadow-[0_0_16px_6px_rgba(244,196,78,0.65)]" />
        </div>

        <svg
          viewBox="0 0 12 16"
          className={`rf-anim absolute bottom-0 h-7 w-5 transition-opacity duration-700 ${
            awakened ? "opacity-100" : "opacity-0"
          }`}
          style={{
            imageRendering: "pixelated",
            animationName: awakened ? "pixelFlameFlicker" : "none",
            animationDuration: isPlaying ? "0.45s" : "1.1s",
            animationTimingFunction: "steps(2)",
            animationIterationCount: "infinite",
            animationDelay: delay,
            filter: `drop-shadow(0 0 8px rgba(${palette.primaryRgb}, 0.85))`,
          }}
        >
          <rect x="5" y="1" width="2" height="2" fill={palette.primary} />
          <rect x="4" y="3" width="4" height="3" fill={palette.primary} />
          <rect x="2" y="6" width="8" height="5" fill={palette.secondary} />
          <rect x="3" y="11" width="6" height="3" fill={palette.tertiary} />
          <rect x="4" y="6" width="4" height="5" fill={palette.primary} />
          <rect x="5" y="8" width="2" height="3" fill={palette.peak} />
        </svg>
      </div>

      {/* Wax Candle Pillar */}
      <div
        className="relative h-8 w-3.5 border transition-colors duration-700"
        style={{
          backgroundColor: awakened ? palette.pillarBg : "#E6D5B8",
          borderColor: awakened ? palette.primary : "#8A6826",
          boxShadow: awakened
            ? `0 0 10px rgba(${palette.primaryRgb}, 0.35)`
            : "none",
        }}
      >
        <div
          className="absolute right-0.5 top-1 h-3 w-0.5"
          style={{
            backgroundColor: awakened ? palette.primary : "#C9B38C",
          }}
        />
      </div>

      {/* Ornate Brass Wall Bracket */}
      <div className="h-2 w-7 border border-[#7A5D24] bg-[#3A2816]" />
      <div className="h-5 w-2.5 border-x border-b border-[#6E5221] bg-[#24180D]" />
      <div
        className="h-1.5 w-4 transition-colors duration-700"
        style={{
          backgroundColor: awakened ? palette.primary : "#6E5221",
          boxShadow: awakened ? `0 0 8px ${palette.primary}` : "none",
        }}
      />
    </div>
  );
}

/**
 * Isolated retro-future secret Conservatory chamber supporting 4 console color
 * modes (Phosphor, DMG-01 Game Boy, Virtual Boy, Outrun '84) + Boss Battle override.
 */
export function SecretConservatoryRoom({
  awakened,
  isPlaying,
  themeId,
  bossMode,
  roomRef,
}: SecretConservatoryRoomProps) {
  const palette = bossMode ? BOSS_PALETTE : CONSOLE_THEMES[themeId];

  const shelfFolios = useMemo(() => {
    const rand = seededRandom(55109);
    const colors = ["#4E2225", "#203B34", "#262E47", "#543B20", "#38261B"];
    return Array.from({ length: 12 }, (_, i) => ({
      id: i,
      color: colors[Math.floor(rand() * colors.length)],
      height: 22 + Math.floor(rand() * 15),
      tilt: i === 3 || i === 10 ? -7 : i === 7 ? 5 : 0,
    }));
  }, []);

  return (
    <div
      ref={roomRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#06080A]"
      style={{ ["--room-energy" as string]: "0" }}
    >
      <style>{`
        @keyframes conduitFlow {
          from { stroke-dashoffset: 240; }
          to { stroke-dashoffset: 0; }
        }
        @keyframes floorGridScroll {
          from { background-position: 0 0, 0 0; }
          to { background-position: 0 44px, 0 0; }
        }
        @keyframes slowSpinCw {
          from { transform: translate(-50%, -50%) rotate(0deg); }
          to { transform: translate(-50%, -50%) rotate(360deg); }
        }
        @keyframes slowSpinCcw {
          from { transform: translate(-50%, -50%) rotate(360deg); }
          to { transform: translate(-50%, -50%) rotate(0deg); }
        }
        @keyframes horizonPulse {
          0%, 100% { opacity: 0.45; }
          50% { opacity: 0.9; }
        }
        @keyframes pixelFlameFlicker {
          0% { transform: scaleY(1) translateY(0); }
          50% { transform: scaleY(1.12) translateY(-1px); }
          100% { transform: scaleY(0.94) translateY(1px); }
        }
        @keyframes pixelSparkRise {
          0% { transform: translateY(0); opacity: 0.95; }
          100% { transform: translateY(-28px); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .rf-anim { animation: none !important; }
        }
      `}</style>

      {/* Stone & Aged Plaster Ambient Backdrop */}
      <div
        className="absolute inset-0 transition-all duration-1000"
        style={{
          background: awakened
            ? palette.bgRadial
            : "radial-gradient(ellipse at 50% 44%, rgba(44, 30, 18, 0.36) 0%, rgba(14, 11, 9, 0.95) 58%, #060504 100%)",
        }}
      />

      {/* Audio-Reactive Ambient Bloom */}
      {awakened && (
        <div
          className="absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: "calc(0.18 + var(--room-energy, 0) * 0.55)",
            background: `radial-gradient(circle at 50% 44%, rgba(${palette.primaryRgb}, 0.32) 0%, rgba(${palette.secondaryRgb}, 0.12) 34%, transparent 66%)`,
          }}
        />
      )}

      {/* Subtle Pixel Stone Masonry Grid */}
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(150,165,160,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(150,165,160,0.1) 1px, transparent 1px)",
          backgroundSize: "52px 30px",
        }}
      />

      {/* Counter-Rotating Holographic Astrolabe Behind the Organ */}
      <div
        className={`absolute left-1/2 top-[43%] h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 transition-opacity duration-1000 sm:h-[560px] sm:w-[560px] ${
          awakened ? "opacity-100" : "opacity-0"
        }`}
      >
        <svg
          viewBox="0 0 400 400"
          className="rf-anim absolute left-1/2 top-1/2 h-full w-full"
          style={{
            animationName: "slowSpinCw",
            animationDuration: bossMode ? "12s" : isPlaying ? "26s" : "60s",
            animationTimingFunction: "linear",
            animationIterationCount: "infinite",
            opacity: "calc(0.28 + var(--room-energy, 0) * 0.45)",
          }}
        >
          <circle
            cx="200"
            cy="200"
            r="182"
            fill="none"
            stroke={palette.primary}
            strokeWidth="1.2"
            strokeDasharray="10 8"
          />
          <polygon
            points="200,26 350,113 350,287 200,374 50,287 50,113"
            fill="none"
            stroke={palette.primary}
            strokeWidth="1"
            opacity="0.45"
          />
          <circle cx="200" cy="18" r="4" fill={palette.primary} />
          <circle cx="200" cy="382" r="4" fill={palette.primary} />
          <circle cx="18" cy="200" r="4" fill={palette.secondary} />
          <circle cx="382" cy="200" r="4" fill={palette.secondary} />
        </svg>

        <svg
          viewBox="0 0 400 400"
          className="rf-anim absolute left-1/2 top-1/2 h-[74%] w-[74%]"
          style={{
            animationName: "slowSpinCcw",
            animationDuration: bossMode ? "9s" : isPlaying ? "18s" : "45s",
            animationTimingFunction: "linear",
            animationIterationCount: "infinite",
            opacity: "calc(0.24 + var(--room-energy, 0) * 0.45)",
          }}
        >
          <circle
            cx="200"
            cy="200"
            r="165"
            fill="none"
            stroke={palette.secondary}
            strokeWidth="1.2"
            strokeDasharray="4 10"
          />
          <rect
            x="84"
            y="84"
            width="232"
            height="232"
            fill="none"
            stroke={palette.secondary}
            strokeWidth="1"
            opacity="0.4"
          />
          <rect
            x="84"
            y="84"
            width="232"
            height="232"
            transform="rotate(45 200 200)"
            fill="none"
            stroke={palette.primary}
            strokeWidth="1"
            opacity="0.35"
          />
        </svg>
      </div>

      {/* Inlaid Wall Circuit Conduits + Animated Racing Energy Pulses */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full transition-opacity duration-1000"
        style={{ opacity: awakened ? 0.85 : 0.16 }}
      >
        <g
          fill="none"
          stroke={
            awakened
              ? `rgba(${palette.primaryRgb}, 0.25)`
              : "rgba(56, 189, 248, 0.35)"
          }
          strokeWidth="1.5"
          strokeLinecap="square"
        >
          <polyline points="0,300 140,300 185,345 185,530 310,530 355,485 560,485" />
          <polyline points="0,336 118,336 158,376 158,568 330,568" />
          <polyline points="1440,300 1300,300 1255,345 1255,530 1130,530 1085,485 880,485" />
          <polyline points="1440,336 1322,336 1282,376 1282,568 1110,568" />
          <polyline points="420,60 420,230 460,270 460,420" />
          <polyline points="1020,60 1020,230 980,270 980,420" />
        </g>

        {awakened && (
          <g
            fill="none"
            strokeWidth="2.2"
            strokeLinecap="square"
            strokeDasharray="24 216"
            className="rf-anim"
            style={{
              animationName: "conduitFlow",
              animationDuration: bossMode ? "1.3s" : isPlaying ? "2.6s" : "7s",
              animationTimingFunction: "linear",
              animationIterationCount: "infinite",
            }}
          >
            <polyline
              points="560,485 355,485 310,530 185,530 185,345 140,300 0,300"
              stroke={palette.primary}
            />
            <polyline
              points="880,485 1085,485 1130,530 1255,530 1255,345 1300,300 1440,300"
              stroke={palette.primary}
            />
            <polyline
              points="330,568 158,568 158,376 118,336 0,336"
              stroke={palette.secondary}
            />
            <polyline
              points="1110,568 1282,568 1282,376 1322,336 1440,336"
              stroke={palette.secondary}
            />
            <polyline
              points="460,420 460,270 420,230 420,60"
              stroke={palette.tertiary}
            />
            <polyline
              points="980,420 980,270 1020,230 1020,60"
              stroke={palette.tertiary}
            />
          </g>
        )}

        <g fill={awakened ? palette.primary : "#38BDF8"}>
          <rect x="182" y="342" width="6" height="6" />
          <rect x="307" y="527" width="6" height="6" />
          <rect x="1252" y="342" width="6" height="6" />
          <rect x="1127" y="527" width="6" height="6" />
          <rect x="417" y="227" width="6" height="6" />
          <rect x="1017" y="227" width="6" height="6" />
        </g>
      </svg>

      {/* Wall-Mounted Candle Sconces (Primary Light Source — Mobile & Desktop) */}
      <div className="absolute left-[4%] top-[24%] sm:left-[7%] sm:top-[28%]">
        <DigitizingSconce
          awakened={awakened}
          isPlaying={isPlaying}
          palette={palette}
          delay="0s"
        />
      </div>

      <div className="absolute right-[4%] top-[24%] sm:right-[7%] sm:top-[28%]">
        <DigitizingSconce
          awakened={awakened}
          isPlaying={isPlaying}
          palette={palette}
          delay="-1.1s"
        />
      </div>

      <div className="absolute left-[22%] top-[12%] hidden scale-90 opacity-90 md:block">
        <DigitizingSconce
          awakened={awakened}
          isPlaying={isPlaying}
          palette={palette}
          delay="-0.6s"
        />
      </div>

      <div className="absolute right-[22%] top-[12%] hidden scale-90 opacity-90 md:block">
        <DigitizingSconce
          awakened={awakened}
          isPlaying={isPlaying}
          palette={palette}
          delay="-1.7s"
        />
      </div>

      {/* Lower Floor: Aged Mahogany Wainscoting -> Scrolling 3D Perspective Grid */}
      <div
        className={`absolute inset-x-0 bottom-0 h-[35vh] overflow-hidden border-t-4 border-[#322318] bg-gradient-to-b ${
          awakened ? palette.floorBg : "from-[#13100E] to-[#060709]"
        }`}
      >
        <div
          className="absolute inset-0 transition-opacity duration-1000"
          style={{
            opacity: awakened ? 0.16 : 0.35,
            backgroundImage:
              "repeating-linear-gradient(90deg, transparent 0px, transparent 84px, rgba(0,0,0,0.65) 84px, rgba(0,0,0,0.65) 88px, rgba(94,234,212,0.08) 88px, rgba(94,234,212,0.08) 90px)",
          }}
        />

        {/* Glowing Retro-Future Horizon Line */}
        <div
          className={`rf-anim absolute inset-x-0 top-0 h-[3px] transition-opacity duration-1000 ${
            awakened ? "opacity-100" : "opacity-0"
          }`}
          style={{
            background: `linear-gradient(90deg, transparent 0%, ${palette.primary} 25%, ${palette.secondary} 50%, ${palette.primary} 75%, transparent 100%)`,
            boxShadow: `0 0 18px 3px rgba(${palette.primaryRgb}, 0.55)`,
            animationName: awakened ? "horizonPulse" : "none",
            animationDuration: bossMode ? "1.6s" : "3.5s",
            animationTimingFunction: "ease-in-out",
            animationIterationCount: "infinite",
          }}
        />

        {/* Scrolling 3D Perspective Grid Floor */}
        <div
          className={`absolute inset-x-[-25%] bottom-0 top-0 transition-opacity duration-1000 ${
            awakened ? "opacity-100" : "opacity-0"
          }`}
          style={{ perspective: "340px" }}
        >
          <div
            className="rf-anim h-[180%] w-full origin-top"
            style={{
              transform: "rotateX(62deg)",
              opacity: "calc(0.32 + var(--room-energy, 0) * 0.45)",
              backgroundImage: `linear-gradient(to bottom, rgba(${palette.primaryRgb}, 0.55) 1px, transparent 1px), linear-gradient(to right, rgba(${palette.primaryRgb}, 0.38) 1px, transparent 1px)`,
              backgroundSize: "44px 44px",
              animationName: awakened ? "floorGridScroll" : "none",
              animationDuration: bossMode ? "0.95s" : isPlaying ? "1.8s" : "6s",
              animationTimingFunction: "linear",
              animationIterationCount: "infinite",
            }}
          />
        </div>
      </div>

      {/* Left Dusty Shelf with Tilted Old Folios & Brass Metronome */}
      <div className="absolute bottom-[27vh] left-[4%] hidden w-[200px] lg:block">
        <div className="flex items-end gap-1 px-2">
          {shelfFolios.slice(0, 8).map((f) => (
            <div
              key={f.id}
              className="w-3.5 rounded-t-[2px] border border-black/50"
              style={{
                height: `${f.height}px`,
                backgroundColor: f.color,
                transform: f.tilt ? `rotate(${f.tilt}deg)` : undefined,
              }}
            />
          ))}
          <div className="relative ml-3 h-10 w-6">
            <svg
              viewBox="0 0 24 36"
              className="h-full w-full"
              style={{ imageRendering: "pixelated" }}
            >
              <polygon
                points="12,2 22,34 2,34"
                fill="#352216"
                stroke="#7D622A"
                strokeWidth="1.5"
              />
              <rect x="11" y="9" width="2" height="20" fill="#140E0A" />
              <line
                x1="12"
                y1="28"
                x2={isPlaying ? "17" : "13"}
                y2="8"
                stroke={awakened ? palette.primary : "#F4C44E"}
                strokeWidth="1.5"
              />
            </svg>
          </div>
        </div>
        <div className="h-2.5 w-full border-t border-[#7B5D2A]/40 bg-[#241811] shadow-[0_8px_16px_rgba(0,0,0,0.85)]" />
      </div>

      {/* Right Retro-Future Tape/Cylinder Rack Silhouette */}
      <div className="absolute bottom-[20vh] right-[4%] hidden w-[176px] opacity-90 lg:block">
        <div
          className="border-2 bg-[#111214]/92 p-3 shadow-[0_12px_28px_rgba(0,0,0,0.85)] transition-colors duration-700"
          style={{
            borderColor: awakened
              ? `rgba(${palette.primaryRgb}, 0.55)`
              : "#3A2B1D",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            {[0, 1].map((spool) => (
              <div
                key={spool}
                className={`flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#6E5632] bg-[#1C1712] ${
                  isPlaying ? "animate-spin" : ""
                }`}
                style={{ animationDuration: bossMode ? "1.6s" : "3.2s" }}
              >
                <div
                  className="relative h-5 w-5 rounded-full border bg-[#0B110E]"
                  style={{ borderColor: `rgba(${palette.primaryRgb}, 0.7)` }}
                >
                  <span
                    className="absolute left-1/2 top-0 h-full w-[1px] -translate-x-1/2"
                    style={{
                      backgroundColor: `rgba(${palette.primaryRgb}, 0.65)`,
                    }}
                  />
                  <span
                    className="absolute left-0 top-1/2 h-[1px] w-full -translate-y-1/2"
                    style={{
                      backgroundColor: `rgba(${palette.primaryRgb}, 0.65)`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2.5 flex items-center justify-between border-t border-[#3A2B1D] pt-2">
            <span className="font-pixel text-[7px] text-[#8A7A60]">
              {bossMode ? "BOSS-08" : "AUX-08"}
            </span>
            <div className="flex items-center gap-1">
              <span
                className="h-1.5 w-1.5 transition-all duration-300"
                style={{
                  backgroundColor: isPlaying ? palette.secondary : "#334155",
                  boxShadow: isPlaying ? `0 0 8px ${palette.secondary}` : "none",
                }}
              />
              <span
                className="h-1.5 w-1.5 transition-all duration-300"
                style={{
                  backgroundColor: isPlaying
                    ? palette.primary
                    : awakened
                      ? palette.secondary
                      : "#334155",
                  boxShadow: isPlaying ? `0 0 8px ${palette.primary}` : "none",
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Drifting Dust Motes */}
      {DUST_MOTES.map((mote) => (
        <span
          key={mote.id}
          className="absolute rounded-none bg-[#DCE8E4]"
          style={{
            left: mote.left,
            top: mote.top,
            width: `${mote.size}px`,
            height: `${mote.size}px`,
            opacity: mote.opacity,
            animationName: "dustFloat",
            animationDuration: mote.duration,
            animationTimingFunction: "linear",
            animationIterationCount: "infinite",
            animationDelay: mote.delay,
          }}
        />
      ))}

      {/* Rising Musical Sparks & Geometric Glyphs During Playback */}
      <div
        className={`absolute inset-0 transition-opacity duration-1000 ${
          isPlaying ? "opacity-90" : "opacity-0"
        }`}
      >
        {AWAKENED_NOTES.map((n) => {
          const color =
            n.slot === 0
              ? palette.primary
              : n.slot === 1
                ? palette.secondary
                : palette.tertiary;
          return (
            <span
              key={n.id}
              className="absolute font-pixel text-[11px]"
              style={{
                left: n.left,
                top: n.top,
                color,
                filter: `drop-shadow(0 0 8px rgba(${palette.primaryRgb}, 0.6))`,
                animationName: "dustFloat",
                animationDuration: n.duration,
                animationTimingFunction: "linear",
                animationIterationCount: "infinite",
                animationDelay: n.delay,
              }}
            >
              {n.symbol}
            </span>
          );
        })}
      </div>

      {/* Deep Edge Vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at 50% 48%, transparent 30%, rgba(4, 5, 7, 0.76) 100%)",
        }}
      />
    </div>
  );
}
