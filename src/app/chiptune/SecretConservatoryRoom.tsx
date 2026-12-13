"use client";

import { useMemo } from "react";

interface SecretConservatoryRoomProps {
  awakened: boolean;
  isPlaying: boolean;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const DUST_MOTES = Array.from({ length: 26 }, (_, idx) => {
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

const AWAKENED_NOTES = Array.from({ length: 12 }, (_, idx) => {
  const rand = seededRandom(88123 + idx * 71);
  return {
    id: idx,
    symbol: idx % 3 === 0 ? "♫" : "♪",
    left: `${12 + Math.floor(rand() * 76)}%`,
    top: `${26 + Math.floor(rand() * 54)}%`,
    duration: `${7 + Math.floor(rand() * 7)}s`,
    delay: `${-Math.floor(rand() * 10)}s`,
    color: idx % 2 === 0 ? "#6EE7B7" : "#F4C44E",
  };
});

/**
 * Isolated retro-future secret Conservatory chamber:
 * Aged stone arches, moonlit mullioned window, antique brass organ pipes, and
 * mahogany wainscoting fused with inlaid glowing phosphor-cyan circuit conduits
 * that softly awaken when the central machine is activated.
 */
export function SecretConservatoryRoom({
  awakened,
  isPlaying,
}: SecretConservatoryRoomProps) {
  const shelfFolios = useMemo(() => {
    const rand = seededRandom(55109);
    const palette = ["#4E2225", "#203B34", "#262E47", "#543B20", "#38261B"];
    return Array.from({ length: 12 }, (_, i) => ({
      id: i,
      color: palette[Math.floor(rand() * palette.length)],
      height: 22 + Math.floor(rand() * 15),
      tilt: i === 3 || i === 10 ? -7 : i === 7 ? 5 : 0,
    }));
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#07090B]"
    >
      {/* Stone & Aged Plaster Ambient Gradient (shifts warmer/phosphor when awakened) */}
      <div
        className="absolute inset-0 transition-opacity duration-1000"
        style={{
          background: awakened
            ? "radial-gradient(ellipse at 50% 42%, rgba(28, 66, 58, 0.42) 0%, rgba(16, 17, 18, 0.92) 56%, #070809 100%)"
            : "radial-gradient(ellipse at 50% 44%, rgba(20, 44, 46, 0.34) 0%, rgba(11, 13, 15, 0.95) 58%, #060708 100%)",
        }}
      />

      {/* Subtle Pixel Stone Masonry Grid */}
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(150,165,160,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(150,165,160,0.1) 1px, transparent 1px)",
          backgroundSize: "52px 30px",
        }}
      />

      {/* Retro-Future Phosphor Conduit Lines Inlaid in the Old Stone Walls */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full transition-opacity duration-1000"
        style={{ opacity: awakened ? (isPlaying ? 0.52 : 0.32) : 0.16 }}
      >
        <g
          fill="none"
          stroke={awakened ? "#5EEAD4" : "#38BDF8"}
          strokeWidth="1.5"
          strokeLinecap="square"
        >
          {/* Left wall conduit leading to center monolith */}
          <polyline points="0,320 140,320 185,365 185,540 310,540 355,495 560,495" />
          <polyline points="0,348 122,348 162,388 162,565 322,565" opacity="0.55" />
          {/* Right wall conduit leading to center monolith */}
          <polyline points="1440,320 1300,320 1255,365 1255,540 1130,540 1085,495 880,495" />
          <polyline points="1440,348 1318,348 1278,388 1278,565 1118,565" opacity="0.55" />
          {/* Vertical phosphor spines flanking the central organ arch */}
          <polyline points="420,90 420,240 460,280 460,430" opacity="0.6" />
          <polyline points="1020,90 1020,240 980,280 980,430" opacity="0.6" />
        </g>
        {/* Glowing junction nodes */}
        <g fill={awakened ? "#6EE7B7" : "#38BDF8"}>
          <rect x="182" y="362" width="6" height="6" />
          <rect x="307" y="537" width="6" height="6" />
          <rect x="1252" y="362" width="6" height="6" />
          <rect x="1127" y="537" width="6" height="6" />
          <rect x="417" y="237" width="6" height="6" />
          <rect x="1017" y="237" width="6" height="6" />
        </g>
      </svg>

      {/* Tall Dusty Arched Window (Upper Left) */}
      <div className="absolute left-[5%] top-[4%] h-[220px] w-[134px] sm:left-[8%] sm:h-[270px] sm:w-[162px]">
        <div
          className="relative h-full w-full overflow-hidden rounded-t-full border-4 border-[#272420] shadow-[inset_0_0_24px_rgba(0,0,0,0.88)]"
          style={{
            background:
              "linear-gradient(180deg, #122130 0%, #1D3342 52%, #111A22 100%)",
          }}
        >
          {/* Pale Moon */}
          <div className="absolute right-6 top-7 h-7 w-7 rounded-full bg-[#DCEBF5]/75 shadow-[0_0_22px_6px_rgba(165,220,245,0.35)]" />
          <div className="absolute left-3 top-14 h-2.5 w-16 bg-[#0B141C]/60" />
          <div className="absolute right-2 top-24 h-2.5 w-20 bg-[#0B141C]/55" />
          {/* Mullions */}
          <div className="absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 bg-[#1D1A17]" />
          <div className="absolute inset-x-0 top-1/3 h-1 bg-[#1D1A17]" />
          <div className="absolute inset-x-0 top-2/3 h-1 bg-[#1D1A17]" />
        </div>
      </div>

      {/* Diagonal Moonlight Shaft */}
      <div
        className="absolute left-[4%] top-[8%] h-[120vh] w-[42vw] origin-top-left -rotate-[18deg] opacity-20 mix-blend-screen sm:w-[32vw]"
        style={{
          background:
            "linear-gradient(180deg, rgba(145, 210, 232, 0.34) 0%, rgba(100, 175, 195, 0.1) 55%, transparent 92%)",
        }}
      />

      {/* Subtle Center Wall Halo behind the Interactive Pipe Organ */}
      <div
        className="absolute left-1/2 top-[12%] h-[360px] w-[min(680px,90vw)] -translate-x-1/2 rounded-t-[200px] transition-all duration-1000"
        style={{
          background: isPlaying
            ? "radial-gradient(ellipse at 50% 60%, rgba(94, 234, 212, 0.14) 0%, rgba(244, 196, 78, 0.06) 45%, transparent 75%)"
            : "radial-gradient(ellipse at 50% 60%, rgba(94, 234, 212, 0.06) 0%, transparent 70%)",
        }}
      />

      {/* Aged Mahogany Wainscoting & Lower Dado Rail */}
      <div className="absolute inset-x-0 bottom-0 h-[35vh] border-t-4 border-[#322318] bg-gradient-to-b from-[#17110D] to-[#0A0807]">
        <div
          className="h-full w-full opacity-35"
          style={{
            backgroundImage:
              "repeating-linear-gradient(90deg, transparent 0px, transparent 84px, rgba(0,0,0,0.65) 84px, rgba(0,0,0,0.65) 88px, rgba(94,234,212,0.08) 88px, rgba(94,234,212,0.08) 90px)",
          }}
        />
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
                stroke={isPlaying ? "#5EEAD4" : "#F4C44E"}
                strokeWidth="1.5"
              />
            </svg>
          </div>
        </div>
        <div className="h-2.5 w-full border-t border-[#7B5D2A]/40 bg-[#241811] shadow-[0_8px_16px_rgba(0,0,0,0.85)]" />
      </div>

      {/* Right Retro-Future Tape/Cylinder Rack Silhouette */}
      <div className="absolute bottom-[20vh] right-[4%] hidden w-[170px] opacity-85 lg:block">
        <div className="border-2 border-[#3A2B1D] bg-[#131110]/90 p-3 shadow-[0_12px_28px_rgba(0,0,0,0.85)]">
          <div className="flex items-center justify-between gap-2">
            {/* Twin Reel-to-Reel Spools */}
            <div
              className={`h-11 w-11 rounded-full border-2 border-[#6E5632] bg-[#1C1712] flex items-center justify-center ${
                isPlaying ? "animate-spin" : ""
              }`}
              style={{ animationDuration: "5s" }}
            >
              <div className="h-3 w-3 rounded-full border border-[#5EEAD4]/60 bg-[#0B110E]" />
            </div>
            <div
              className={`h-11 w-11 rounded-full border-2 border-[#6E5632] bg-[#1C1712] flex items-center justify-center ${
                isPlaying ? "animate-spin" : ""
              }`}
              style={{ animationDuration: "5s" }}
            >
              <div className="h-3 w-3 rounded-full border border-[#5EEAD4]/60 bg-[#0B110E]" />
            </div>
          </div>
          <div className="mt-2.5 flex items-center justify-between border-t border-[#3A2B1D] pt-2">
            <span className="font-pixel text-[7px] text-[#8A7A60]">AUX-08</span>
            <span
              className="h-1.5 w-1.5 transition-all duration-500"
              style={{
                backgroundColor: isPlaying
                  ? "#5EEAD4"
                  : awakened
                    ? "#F4C44E"
                    : "#334155",
                boxShadow: isPlaying ? "0 0 8px #5EEAD4" : "none",
              }}
            />
          </div>
        </div>
      </div>

      {/* Flickering Brass Oil Sconces (Left & Right) */}
      <div className="absolute left-[3%] top-[36%] hidden sm:block">
        <div className="animate-candle relative flex flex-col items-center">
          <div className="h-20 w-20 rounded-full bg-[#F4C44E]/12 blur-xl" />
          <div className="-mt-12 h-3 w-2 rounded-t-full bg-[#FFD97D] shadow-[0_0_16px_5px_rgba(244,196,78,0.45)]" />
          <div className="h-4 w-3 border border-[#8A6826] bg-[#332215]" />
          <div className="h-2 w-6 bg-[#5E471E]" />
        </div>
      </div>

      <div className="absolute right-[3%] top-[36%] hidden sm:block">
        <div
          className="animate-candle relative flex flex-col items-center"
          style={{ animationDelay: "-1.1s" }}
        >
          <div className="h-20 w-20 rounded-full bg-[#F4C44E]/12 blur-xl" />
          <div className="-mt-12 h-3 w-2 rounded-t-full bg-[#FFD97D] shadow-[0_0_16px_5px_rgba(244,196,78,0.45)]" />
          <div className="h-4 w-3 border border-[#8A6826] bg-[#332215]" />
          <div className="h-2 w-6 bg-[#5E471E]" />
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
            animation: `dustFloat ${mote.duration} linear infinite`,
            animationDelay: mote.delay,
          }}
        />
      ))}

      {/* Phosphor Musical Sparks That Rise During Playback */}
      <div
        className={`absolute inset-0 transition-opacity duration-1000 ${
          isPlaying ? "opacity-85" : "opacity-0"
        }`}
      >
        {AWAKENED_NOTES.map((n) => (
          <span
            key={n.id}
            className="absolute font-pixel text-[11px] drop-shadow-[0_0_10px_rgba(94,234,212,0.55)]"
            style={{
              left: n.left,
              top: n.top,
              color: n.color,
              animation: `dustFloat ${n.duration} linear infinite`,
              animationDelay: n.delay,
            }}
          >
            {n.symbol}
          </span>
        ))}
      </div>

      {/* Deep Edge Vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at 50% 48%, transparent 28%, rgba(4, 5, 6, 0.78) 100%)",
        }}
      />
    </div>
  );
}
