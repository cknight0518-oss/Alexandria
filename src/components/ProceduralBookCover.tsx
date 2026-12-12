"use client";

import { useMemo } from "react";

interface ProceduralBookCoverProps {
  seed: string;
  title: string;
  author: string;
  subjects?: string[];
  className?: string;
}

interface BindingPalette {
  name: string;
  coverBg: string;
  coverDeep: string;
  spineBg: string;
  plateBg: string;
  gold: string;
  goldDim: string;
  ink: string;
  emblem: "quill" | "compass" | "skull" | "lantern" | "hourglass" | "crown" | "laurel";
}

const PALETTES: Record<string, BindingPalette> = {
  oxblood: {
    name: "oxblood",
    coverBg: "#4A181B",
    coverDeep: "#2A0C0E",
    spineBg: "#331012",
    plateBg: "#1F0A0B",
    gold: "#E6B951",
    goldDim: "#8F6B24",
    ink: "#F4E8CF",
    emblem: "skull",
  },
  forest: {
    name: "forest",
    coverBg: "#1C3A2B",
    coverDeep: "#0F2218",
    spineBg: "#13291E",
    plateBg: "#0D1C14",
    gold: "#DFB85A",
    goldDim: "#83692A",
    ink: "#F1E8D2",
    emblem: "compass",
  },
  indigo: {
    name: "indigo",
    coverBg: "#1A2540",
    coverDeep: "#0E1426",
    spineBg: "#121A2E",
    plateBg: "#0B101F",
    gold: "#E5C166",
    goldDim: "#876F30",
    ink: "#EFE8D6",
    emblem: "lantern",
  },
  ochre: {
    name: "ochre",
    coverBg: "#5B3D1E",
    coverDeep: "#36220F",
    spineBg: "#422B14",
    plateBg: "#26180B",
    gold: "#F2C964",
    goldDim: "#9A772A",
    ink: "#F8EED8",
    emblem: "hourglass",
  },
  plum: {
    name: "plum",
    coverBg: "#3C1E3B",
    coverDeep: "#210F21",
    spineBg: "#2B142A",
    plateBg: "#180B18",
    gold: "#E8C06A",
    goldDim: "#8A6D31",
    ink: "#F5EAD5",
    emblem: "laurel",
  },
  umber: {
    name: "umber",
    coverBg: "#3F2A1D",
    coverDeep: "#24160E",
    spineBg: "#2E1E14",
    plateBg: "#1B110B",
    gold: "#E6BA55",
    goldDim: "#8C6C26",
    ink: "#F4EBD6",
    emblem: "quill",
  },
};

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickPalette(seed: string, subjects: string[] = []): BindingPalette {
  const joined = subjects.join(" ").toLowerCase();

  if (/(horror|gothic|ghost|mystery|detective|crime|murder|occult)/.test(joined)) {
    return PALETTES.oxblood;
  }
  if (/(adventure|sea|voyage|travel|nature|forest|island|western)/.test(joined)) {
    return PALETTES.forest;
  }
  if (/(philosophy|science|astronomy|mathematics|utopia|speculative|psychology)/.test(joined)) {
    return PALETTES.indigo;
  }
  if (/(history|war|ancient|biography|roman|greek|empire|chronicle)/.test(joined)) {
    return PALETTES.ochre;
  }
  if (/(poetry|drama|plays|romance|love|myth|fairy|legend)/.test(joined)) {
    return PALETTES.plum;
  }

  const all = Object.values(PALETTES);
  return all[hashString(seed) % all.length];
}

function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.length > maxChars ? `${word.slice(0, maxChars - 1)}…` : word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length + 2) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length >= maxChars ? `${last.slice(0, maxChars - 1)}…` : `${last}…`;
  }
  return lines;
}

function renderEmblem(emblem: BindingPalette["emblem"], color: string) {
  switch (emblem) {
    case "skull":
      return (
        <g fill={color}>
          <rect x="92" y="196" width="16" height="12" />
          <rect x="94" y="194" width="12" height="2" />
          <rect x="95" y="208" width="10" height="4" />
          <rect x="95" y="200" width="3" height="3" fill="#1F0A0B" />
          <rect x="102" y="200" width="3" height="3" fill="#1F0A0B" />
          <rect x="99" y="205" width="2" height="2" fill="#1F0A0B" />
        </g>
      );
    case "compass":
      return (
        <g stroke={color} strokeWidth="2" fill="none">
          <circle cx="100" cy="204" r="10" />
          <polygon points="100,192 103,204 100,216 97,204" fill={color} stroke="none" />
          <polygon points="88,204 100,201 112,204 100,207" fill={color} stroke="none" opacity="0.6" />
        </g>
      );
    case "lantern":
      return (
        <g fill={color}>
          <rect x="95" y="192" width="10" height="2" />
          <rect x="93" y="195" width="14" height="14" fill="none" stroke={color} strokeWidth="2" />
          <rect x="98" y="199" width="4" height="6" opacity="0.85" />
          <rect x="91" y="210" width="18" height="3" />
        </g>
      );
    case "hourglass":
      return (
        <g fill={color}>
          <rect x="92" y="193" width="16" height="2" />
          <rect x="92" y="213" width="16" height="2" />
          <polygon points="94,195 106,195 100,204" opacity="0.85" />
          <polygon points="100,204 106,213 94,213" opacity="0.55" />
        </g>
      );
    case "laurel":
      return (
        <g fill="none" stroke={color} strokeWidth="2">
          <path d="M96 214 C88 208 88 198 96 193" />
          <path d="M104 214 C112 208 112 198 104 193" />
          <circle cx="100" cy="204" r="2.5" fill={color} stroke="none" />
        </g>
      );
    case "crown":
      return (
        <g fill={color}>
          <polygon points="90,210 92,197 97,203 100,195 103,203 108,197 110,210" />
          <rect x="90" y="211" width="20" height="3" />
        </g>
      );
    case "quill":
    default:
      return (
        <g fill={color}>
          <path d="M92 214 L106 193 C110 197 107 205 97 210 Z" />
          <rect x="90" y="213" width="6" height="2" />
        </g>
      );
  }
}

/**
 * Deterministic dusty-antique hardcover SVG generator for Project Gutenberg (Deep Stacks) books.
 */
export function ProceduralBookCover({
  seed,
  title,
  author,
  subjects = [],
  className = "",
}: ProceduralBookCoverProps) {
  const { palette, titleLines, authorLines, speckles, gradId } = useMemo(() => {
    const h = hashString(`${seed}:${title}`);
    const pal = pickPalette(seed, subjects);
    const tLines = wrapLines(title, 15, 4);
    const aLines = wrapLines(author, 20, 2);

    // Deterministic dust & scuff speckles
    const dots: Array<{ x: number; y: number; r: number; o: number }> = [];
    let state = h || 1337;
    for (let i = 0; i < 24; i++) {
      state = Math.imul(state ^ (state >>> 15), 2246822507) >>> 0;
      const x = 24 + (state % 162);
      state = Math.imul(state ^ (state >>> 13), 3266489909) >>> 0;
      const y = 12 + (state % 276);
      const r = 0.7 + ((state >>> 8) % 14) / 10;
      const o = 0.06 + ((state >>> 16) % 12) / 100;
      dots.push({ x, y, r, o });
    }

    return {
      palette: pal,
      titleLines: tLines,
      authorLines: aLines,
      speckles: dots,
      gradId: `book-grad-${h.toString(36)}`,
    };
  }, [seed, title, author, subjects]);

  return (
    <svg
      viewBox="0 0 200 300"
      role="img"
      aria-label={`${title} by ${author}`}
      className={`h-full w-full select-none ${className}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={palette.coverBg} />
          <stop offset="100%" stopColor={palette.coverDeep} />
        </linearGradient>
      </defs>

      {/* Main antique leather/cloth cover */}
      <rect x="0" y="0" width="200" height="300" fill={`url(#${gradId})`} />

      {/* Left book spine + raised binding ribs */}
      <rect x="0" y="0" width="20" height="300" fill={palette.spineBg} />
      <rect x="19" y="0" width="2" height="300" fill="#000000" opacity="0.45" />
      <rect x="21" y="0" width="1" height="300" fill={palette.gold} opacity="0.22" />
      {[42, 92, 150, 208, 258].map((y) => (
        <g key={y}>
          <rect x="2" y={y} width="16" height="4" fill={palette.goldDim} opacity="0.55" />
          <rect x="2" y={y + 4} width="16" height="2" fill="#000000" opacity="0.45" />
        </g>
      ))}

      {/* Subtle aged dust speckles */}
      {speckles.map((dot, idx) => (
        <circle
          key={idx}
          cx={dot.x}
          cy={dot.y}
          r={dot.r}
          fill="#F5EBD6"
          opacity={dot.o}
        />
      ))}

      {/* Double gold-foil pixel border */}
      <rect
        x="28"
        y="12"
        width="160"
        height="276"
        fill="none"
        stroke={palette.gold}
        strokeWidth="2"
        opacity="0.82"
      />
      <rect
        x="33"
        y="17"
        width="150"
        height="266"
        fill="none"
        stroke={palette.goldDim}
        strokeWidth="1"
        opacity="0.7"
      />

      {/* Brass corner clasps */}
      {[
        [28, 12],
        [178, 12],
        [28, 278],
        [178, 278],
      ].map(([cx, cy], idx) => (
        <rect
          key={idx}
          x={cx}
          y={cy}
          width="10"
          height="10"
          fill={palette.gold}
          opacity="0.75"
        />
      ))}

      {/* Top Deep Stacks seal */}
      <text
        x="108"
        y="37"
        textAnchor="middle"
        fill={palette.gold}
        fontSize="7"
        fontFamily="monospace"
        letterSpacing="2"
        opacity="0.8"
      >
        DEEP STACKS
      </text>

      {/* Gold-framed Title Plate */}
      <rect
        x="40"
        y="48"
        width="136"
        height="122"
        fill={palette.plateBg}
        stroke={palette.gold}
        strokeWidth="1.5"
        opacity="0.92"
      />

      {/* Title lines */}
      {titleLines.map((line, idx) => {
        const startY = 82 + (4 - titleLines.length) * 8;
        return (
          <text
            key={idx}
            x="108"
            y={startY + idx * 20}
            textAnchor="middle"
            fill={palette.ink}
            fontSize="13.5"
            fontWeight="700"
            fontFamily="Georgia, serif"
          >
            {line}
          </text>
        );
      })}

      {/* Divider ornament */}
      <line
        x1="64"
        y1="184"
        x2="152"
        y2="184"
        stroke={palette.goldDim}
        strokeWidth="1"
      />

      {/* Subject-matched pixel emblem */}
      <g transform="translate(8, 0)">{renderEmblem(palette.emblem, palette.gold)}</g>

      {/* Author plate */}
      {authorLines.map((line, idx) => (
        <text
          key={idx}
          x="108"
          y={240 + idx * 14}
          textAnchor="middle"
          fill={palette.gold}
          fontSize="10.5"
          fontFamily="Georgia, serif"
          letterSpacing="0.5"
        >
          {line}
        </text>
      ))}

      {/* Bottom wear vignette */}
      <rect x="20" y="280" width="180" height="20" fill="#000000" opacity="0.22" />
    </svg>
  );
}
