import type { MusicRecording, MutopiaScore } from "@/types/music";

const STOP_WORDS = new Set([
  "in",
  "of",
  "the",
  "and",
  "for",
  "major",
  "minor",
  "flat",
  "sharp",
  "from",
  "with",
  "on",
  "to",
  "a",
  "an",
  "de",
  "la",
  "le",
  "des",
  "du",
  "en",
  "pour",
  "piano",
  "solo",
  "violin",
  "cello",
  "guitar",
  "orchestra",
]);

export function extractComposerLastName(raw: string): string {
  const cleaned = raw
    .replace(/\([^)]*\)/g, " ")
    .replace(/^by\s+/i, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  // If "Last, First" format, take before comma
  if (cleaned.includes(",")) {
    const firstPart = cleaned.split(",")[0].replace(/[^a-z\s]/g, " ").trim();
    const parts = firstPart.split(/\s+/).filter(Boolean);
    return parts[parts.length - 1] ?? "";
  }

  const parts = cleaned
    .replace(/[^a-z\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 1 && w !== "von" && w !== "van" && w !== "de");
  return parts[parts.length - 1] ?? "";
}

export function extractCatalogNumbers(text: string): string[] {
  const normalized = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  const patterns = [
    /\b(bwv)\s*\.?\s*(\d+[a-z]?)\b/g,
    /\b(op|opus)\s*\.?\s*(\d+)\b/g,
    /\b(k|kv)\s*\.?\s*(\d+[a-z]?)\b/g,
    /\b(rv)\s*\.?\s*(\d+)\b/g,
    /\b(d)\s*\.?\s*(\d{2,4})\b/g,
    /\b(woo)\s*\.?\s*(\d+)\b/g,
    /\b(s)\s*\.?\s*(\d{2,3})\b/g,
    /\b(hob)\s*\.?\s*([ivx]+:\d+)\b/g,
  ];

  const found = new Set<string>();
  for (const regex of patterns) {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(normalized)) !== null) {
      const prefix = m[1] === "opus" ? "op" : m[1] === "kv" ? "k" : m[1];
      found.add(`${prefix}:${m[2]}`);
    }
  }
  return Array.from(found);
}

function tokenizeTitle(text: string): Set<string> {
  const tokens = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(tokens);
}

function scoreMatch(
  composerLastA: string,
  textA: string,
  composerLastB: string,
  textB: string
): number {
  // Require composer surname match (or surname appearing in the other's title/composer)
  const hayA = `${composerLastA} ${textA}`.toLowerCase();
  const hayB = `${composerLastB} ${textB}`.toLowerCase();
  const sameComposer =
    Boolean(composerLastA && composerLastB && composerLastA === composerLastB) ||
    (composerLastA.length >= 4 && hayB.includes(composerLastA)) ||
    (composerLastB.length >= 4 && hayA.includes(composerLastB));

  if (!sameComposer) return 0;

  let points = 0;

  // Catalog / Opus number match is a very strong signal
  const catsA = extractCatalogNumbers(textA);
  const catsB = new Set(extractCatalogNumbers(textB));
  for (const cat of catsA) {
    if (catsB.has(cat)) {
      points += 50;
    }
  }

  // Title keyword overlap
  const tokensA = tokenizeTitle(textA);
  const tokensB = tokenizeTitle(textB);
  let overlap = 0;
  for (const tok of tokensA) {
    if (tokensB.has(tok)) overlap++;
  }

  if (overlap >= 2) {
    points += overlap * 15;
  } else if (overlap === 1 && points >= 50) {
    points += 10;
  }

  return points;
}

/**
 * Finds the best matching Mutopia sheet music score for a public-domain recording.
 */
export function findMatchingScoreForRecording(
  recording: Pick<MusicRecording, "title" | "composer">,
  scores: MutopiaScore[]
): MutopiaScore | null {
  const recComposerLast = extractComposerLastName(
    recording.composer || recording.title
  );
  const recText = `${recording.title} ${recording.composer}`;

  let bestScore: MutopiaScore | null = null;
  let bestPoints = 29; // minimum threshold (either opus match OR >=2 distinct title tokens)

  for (const score of scores) {
    const pts = scoreMatch(
      recComposerLast,
      recText,
      score.composerLast,
      `${score.title} ${score.opus ?? ""}`
    );
    if (pts > bestPoints) {
      bestPoints = pts;
      bestScore = score;
    }
  }

  return bestScore;
}

/**
 * Finds the best matching recording for a Mutopia sheet music score from a list of recordings.
 */
export function findMatchingRecordingForScore(
  score: MutopiaScore,
  recordings: MusicRecording[]
): MusicRecording | null {
  const scoreText = `${score.title} ${score.opus ?? ""}`;
  let bestRec: MusicRecording | null = null;
  let bestPoints = 29;

  for (const rec of recordings) {
    const recComposerLast = extractComposerLastName(rec.composer || rec.title);
    const pts = scoreMatch(
      score.composerLast,
      scoreText,
      recComposerLast,
      `${rec.title} ${rec.composer}`
    );
    if (pts > bestPoints) {
      bestPoints = pts;
      bestRec = rec;
    }
  }

  return bestRec;
}
