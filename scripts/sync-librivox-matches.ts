import fs from "node:fs/promises";
import path from "node:path";
import type { CatalogData } from "../src/types/catalog";
import type { LibriVoxMatchMap } from "../src/types/literature";

const LIBRIVOX_API = "https://librivox.org/api/feed/audiobooks/";
const CATALOG_PATH = path.join(process.cwd(), "public", "data", "catalog.json");
const OUTPUT_PATH = path.join(process.cwd(), "public", "data", "librivox-matches.json");
const REQUEST_TIMEOUT_MS = 15_000;
const MIN_RETENTION_RATIO = 0.9;

interface RawLibriVoxItem {
  id: string;
  title?: string;
  language?: string;
  totaltime?: string;
  totaltimesecs?: number;
  url_zip_file?: string;
  url_librivox?: string;
  authors?: Array<{ first_name?: string; last_name?: string }>;
}

const PARTIAL_TITLE_REGEX = /\b(partial|excerpt|sample|version\s*x|in progress|chapters?\s*\d+\s*[-–])\b/i;

function normalizeTitle(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\([^)]*\)/g, "")
    .replace(/\b(version|dramatic reading|solo|vol\.?\s*\d+)\b.*$/i, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/^(the|a|an)\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractLastName(raw: string): string {
  const cleaned = raw.toLowerCase().replace(/[^a-z\s]/g, " ").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

async function readExistingMatches(): Promise<{
  count: number;
  raw: string | null;
}> {
  try {
    const raw = await fs.readFile(OUTPUT_PATH, "utf8");
    const parsed = JSON.parse(raw) as LibriVoxMatchMap;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return { count: Object.keys(parsed).length, raw };
    }
    throw new Error("Existing librivox-matches.json is not a JSON object.");
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") {
      return { count: 0, raw: null };
    }
    throw err;
  }
}

async function main() {
  const existing = await readExistingMatches();
  const rawCatalog = await fs.readFile(CATALOG_PATH, "utf8");
  const catalog = JSON.parse(rawCatalog) as CatalogData;

  // Build lookup: normalizedTitle -> array of { slug, authorLast }
  const titleIndex = new Map<string, Array<{ slug: string; authorLast: string }>>();
  for (const book of catalog.books) {
    const key = normalizeTitle(book.title);
    if (!key) continue;
    const list = titleIndex.get(key) ?? [];
    list.push({ slug: book.slug, authorLast: extractLastName(book.author) });
    titleIndex.set(key, list);
  }

  console.log(
    `Loaded ${catalog.books.length} Standard Ebooks (${titleIndex.size} normalized titles). Scanning LibriVox...`
  );

  const matches: LibriVoxMatchMap = {};
  const matchMeta = new Map<string, { numericId: number; secs: number }>();
  const pageSize = 500;
  const maxPages = 45; // up to ~22,500 audiobooks
  let hadUpstreamError = false;

  for (let page = 0; page < maxPages; page++) {
    const offset = page * pageSize;
    const url = `${LIBRIVOX_API}?format=json&limit=${pageSize}&offset=${offset}`;
    let res: Response;
    try {
      res = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "AlexandriaLibrary/2.0 (catalog match sync)",
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      hadUpstreamError = true;
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`LibriVox fetch failed at offset ${offset} (${msg}), stopping.`);
      break;
    }

    if (res.status === 404) break;
    if (!res.ok) {
      hadUpstreamError = true;
      console.warn(`LibriVox returned HTTP ${res.status} at offset ${offset}, stopping.`);
      break;
    }

    const data = (await res.json()) as { books?: RawLibriVoxItem[] };
    const items = data.books ?? [];
    if (items.length === 0) break;

    for (const item of items) {
      if (item.language && item.language.toLowerCase() !== "english") continue;
      if (!item.title || !item.url_zip_file) continue;
      const secs = Number(item.totaltimesecs ?? 0) || 0;
      if (secs <= 0 || PARTIAL_TITLE_REGEX.test(item.title)) continue;

      const numericId = Number.parseInt(String(item.id), 10) || 0;
      const key = normalizeTitle(item.title);
      const candidates = titleIndex.get(key);
      if (!candidates) continue;

      const lvLastNames = new Set(
        (item.authors ?? [])
          .map((a) => extractLastName(a.last_name || a.first_name || ""))
          .filter(Boolean)
      );

      for (const candidate of candidates) {
        if (candidate.authorLast && !lvLastNames.has(candidate.authorLast)) {
          continue;
        }
        const prev = matchMeta.get(candidate.slug);
        // Prefer the latest complete recording (highest LibriVox ID),
        // unless the newer one is suspiciously short (<40% of an existing complete version)
        const isSuspiciouslyShort = prev && secs < prev.secs * 0.4;
        if (!prev || (numericId > prev.numericId && !isSuspiciouslyShort)) {
          matchMeta.set(candidate.slug, { numericId, secs });
          matches[candidate.slug] = {
            librivoxId: String(item.id),
            title: item.title.trim(),
            totalTime: item.totaltime ?? "",
            zipUrl: item.url_zip_file.replace(/^http:\/\//i, "https://"),
            librivoxUrl: (item.url_librivox ?? "").replace(/^http:\/\//i, "https://"),
          };
        }
      }
    }

    if ((page + 1) % 5 === 0) {
      console.log(
        `Scanned ${(page + 1) * pageSize} LibriVox entries -> ${Object.keys(matches).length} matches so far...`
      );
    }

    if (items.length < pageSize) break;
    await new Promise((r) => setTimeout(r, 200));
  }

  const sortedKeys = Object.keys(matches).sort();
  const newCount = sortedKeys.length;
  const minAllowed = Math.floor(existing.count * MIN_RETENTION_RATIO);

  if (newCount === 0) {
    throw new Error(
      `Safeguard triggered: LibriVox sync produced 0 matches (existing: ${existing.count}). Leaving ${OUTPUT_PATH} untouched.`
    );
  }

  if (existing.count > 0 && newCount < minAllowed) {
    throw new Error(
      `Safeguard triggered: match count dropped from ${existing.count} to ${newCount} (below ${Math.round(MIN_RETENTION_RATIO * 100)}% threshold of ${minAllowed}). Leaving ${OUTPUT_PATH} untouched.`
    );
  }

  if (hadUpstreamError && existing.count > 0 && newCount < existing.count) {
    throw new Error(
      `Safeguard triggered: upstream LibriVox error occurred and match count decreased (${existing.count} -> ${newCount}). Leaving ${OUTPUT_PATH} untouched.`
    );
  }

  const orderedMatches: LibriVoxMatchMap = {};
  for (const key of sortedKeys) {
    orderedMatches[key] = matches[key];
  }

  const serialized = `${JSON.stringify(orderedMatches, null, 2)}\n`;
  if (existing.raw !== null && existing.raw.trim() === serialized.trim()) {
    console.log(
      `LibriVox matches unchanged (${newCount} matches). Skipping write.`
    );
    return;
  }

  await fs.writeFile(OUTPUT_PATH, serialized, "utf8");
  console.log(
    `Done! Wrote ${newCount} Standard Ebooks <-> LibriVox matches to ${OUTPUT_PATH} (was ${existing.count}).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
