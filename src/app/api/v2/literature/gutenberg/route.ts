import { NextResponse, type NextRequest } from "next/server";
import { apiError } from "@/lib/api-error";
import { requireAuthorizedUser } from "@/lib/auth-guard";
import type { GutenbergBook, GutenbergSearchResponse } from "@/types/literature";

export const runtime = "nodejs";

const GUTENBERG_OPDS_BASE = "https://www.gutenberg.org/ebooks/search.opds/";
const GUTENDEX_FALLBACK_BASE = "https://gutendex.com/books/";
const FETCH_TIMEOUT_MS = 10_000;
const FALLBACK_TIMEOUT_MS = 7_000;
const OUTAGE_COOLDOWN_MS = 60_000;
const PAGE_SIZE = 25;

// Short-lived circuit breaker so an active Gutenberg outage doesn't stall every request for 10s
let opdsDownUntil = 0;

interface GutendexAuthor {
  name?: string;
}

interface GutendexBook {
  id: number;
  title?: string;
  authors?: GutendexAuthor[];
  subjects?: string[];
  bookshelves?: string[];
  languages?: string[];
  download_count?: number;
  formats?: Record<string, string>;
}

interface GutendexResponse {
  next?: string | null;
  results?: GutendexBook[];
}

function formatGutendexAuthor(authors?: GutendexAuthor[]): string {
  if (!authors || authors.length === 0) return "Unknown Author";
  const names = authors
    .map((a) => (a.name ?? "").trim())
    .filter(Boolean)
    .map((name) => {
      // Convert "Austen, Jane" -> "Jane Austen"
      const parts = name.split(",").map((p) => p.trim());
      return parts.length === 2 && parts[0] && parts[1]
        ? `${parts[1]} ${parts[0]}`
        : name;
    });
  return names.length > 0 ? names.join(", ") : "Unknown Author";
}

async function fetchFromOpds(
  q: string,
  topic: string,
  page: number
): Promise<GutenbergSearchResponse> {
  const startIndex = (page - 1) * PAGE_SIZE + 1;
  const upstreamParams = new URLSearchParams();
  const queryParts: string[] = [];
  if (q) queryParts.push(q);
  if (topic) queryParts.push(topic);

  if (queryParts.length > 0) {
    upstreamParams.set("query", queryParts.join(" "));
  } else {
    upstreamParams.set("sort_order", "downloads");
  }

  if (startIndex > 1) {
    upstreamParams.set("start_index", String(startIndex));
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(
      `${GUTENBERG_OPDS_BASE}?${upstreamParams.toString()}`,
      {
        headers: {
          Accept: "application/atom+xml, application/xml, text/xml",
          "User-Agent":
            "AlexandriaLibrary/2.0 (personal public-domain library)",
        },
        next: { revalidate: 3600 },
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      throw new Error(`Project Gutenberg catalog returned HTTP ${res.status}.`);
    }

    const xml = await res.text();
    if (!/<feed[\s>]/i.test(xml)) {
      throw new Error(
        "Project Gutenberg returned an unexpected non-OPDS response (possible outage)."
      );
    }

    const { books, hasNext } = parseOpdsEntries(xml, topic);
    return {
      count: books.length,
      page,
      hasNext,
      hasPrev: page > 1,
      books,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFromGutendexFallback(
  q: string,
  topic: string,
  page: number
): Promise<GutenbergSearchResponse> {
  const params = new URLSearchParams();
  if (q) params.set("search", q);
  if (topic) params.set("topic", topic);
  if (page > 1) params.set("page", String(page));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FALLBACK_TIMEOUT_MS);

  try {
    const res = await fetch(`${GUTENDEX_FALLBACK_BASE}?${params.toString()}`, {
      headers: {
        Accept: "application/json",
        "User-Agent": "AlexandriaLibrary/2.0 (personal public-domain library)",
      },
      next: { revalidate: 3600 },
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Gutendex fallback returned HTTP ${res.status}.`);
    }

    const json = (await res.json()) as GutendexResponse;
    const rawResults = Array.isArray(json.results) ? json.results : [];
    const books: GutenbergBook[] = rawResults
      .filter((item) => Number.isFinite(item.id) && item.id > 0)
      .slice(0, PAGE_SIZE)
      .map((item) => {
        const gutenbergId = item.id;
        const epubUrl =
          item.formats?.["application/epub+zip"] ??
          `https://www.gutenberg.org/ebooks/${gutenbergId}.epub3.images`;
        return {
          slug: `gutenberg:${gutenbergId}`,
          gutenbergId,
          title: (item.title ?? "Untitled").trim(),
          author: formatGutendexAuthor(item.authors),
          subjects: Array.isArray(item.subjects) ? item.subjects.slice(0, 6) : [],
          bookshelves: Array.isArray(item.bookshelves)
            ? item.bookshelves.slice(0, 4)
            : [],
          languages:
            Array.isArray(item.languages) && item.languages.length > 0
              ? item.languages
              : ["en"],
          downloadCount: Number(item.download_count ?? 0) || 0,
          epubUrl,
          epubNoImagesUrl: `https://www.gutenberg.org/ebooks/${gutenbergId}.epub.noimages`,
        };
      });

    return {
      count: books.length,
      page,
      hasNext: Boolean(json.next),
      hasPrev: page > 1,
      books,
    };
  } finally {
    clearTimeout(timer);
  }
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block: string, tagName: string): string {
  const match = block.match(
    new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, "i")
  );
  return match?.[1] ? decodeXmlEntities(match[1]) : "";
}

function parseOpdsEntries(xml: string, topicHint: string): {
  books: GutenbergBook[];
  hasNext: boolean;
} {
  const hasNext = /rel=["']next["']/i.test(xml);
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
  const books: GutenbergBook[] = [];
  const seenIds = new Set<number>();

  let match: RegExpExecArray | null;
  while ((match = entryRegex.exec(xml)) !== null) {
    const entry = match[1];
    const idText = extractTag(entry, "id");
    const idMatch = idText.match(/\/ebooks\/(\d+)\.opds$/i);
    if (!idMatch?.[1]) continue;

    const gutenbergId = Number.parseInt(idMatch[1], 10);
    if (!Number.isFinite(gutenbergId) || seenIds.has(gutenbergId)) continue;
    seenIds.add(gutenbergId);

    const title = extractTag(entry, "title") || "Untitled";
    const author = extractTag(entry, "content") || "Unknown Author";

    books.push({
      slug: `gutenberg:${gutenbergId}`,
      gutenbergId,
      title,
      author,
      subjects: topicHint ? [topicHint] : [],
      bookshelves: [],
      languages: ["en"],
      downloadCount: 0,
      epubUrl: `https://www.gutenberg.org/ebooks/${gutenbergId}.epub3.images`,
      epubNoImagesUrl: `https://www.gutenberg.org/ebooks/${gutenbergId}.epub.noimages`,
    });
  }

  return { books, hasNext };
}

export async function GET(request: NextRequest) {
  const auth = await requireAuthorizedUser(request);
  if (!auth.ok) {
    return auth.response;
  }

  const { searchParams } = request.nextUrl;
  const q = (searchParams.get("q") ?? "").trim();
  const topic = (searchParams.get("topic") ?? "").trim();
  const pageRaw = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? pageRaw : 1;

  const now = Date.now();
  const opdsInCooldown = now < opdsDownUntil;

  if (!opdsInCooldown) {
    try {
      const payload = await fetchFromOpds(q, topic, page);
      return NextResponse.json(payload, {
        status: 200,
        headers: {
          "Cache-Control": "private, max-age=300",
        },
      });
    } catch {
      // Trip short cooldown so follow-up requests fail over immediately
      opdsDownUntil = Date.now() + OUTAGE_COOLDOWN_MS;
    }
  }

  try {
    const fallbackPayload = await fetchFromGutendexFallback(q, topic, page);
    return NextResponse.json(fallbackPayload, {
      status: 200,
      headers: {
        "Cache-Control": "private, max-age=300",
        "X-Gutenberg-Source": "gutendex-fallback",
      },
    });
  } catch {
    return apiError(
      503,
      "EPUB_FETCH_FAILED",
      "Project Gutenberg is temporarily unavailable. Your curated Standard Ebooks and Audiobooks are unaffected — please try again shortly."
    );
  }
}
