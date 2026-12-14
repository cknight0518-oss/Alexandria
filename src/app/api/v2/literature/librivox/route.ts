import { NextResponse, type NextRequest } from "next/server";
import { apiError } from "@/lib/api-error";
import { requireAuthorizedUser } from "@/lib/auth-guard";
import type {
  LibriVoxAudiobook,
  LibriVoxChapter,
  LibriVoxSearchResponse,
} from "@/types/literature";

export const runtime = "nodejs";

const LIBRIVOX_API_BASE = "https://librivox.org/api/feed/audiobooks/";
const FETCH_TIMEOUT_MS = 10_000;

interface RawLibriVoxAuthor {
  first_name?: string;
  last_name?: string;
}

interface RawLibriVoxSection {
  id?: string;
  section_number?: string;
  title?: string;
  listen_url?: string;
  playtime?: string | number;
}

interface RawLibriVoxBook {
  id: string;
  title?: string;
  description?: string;
  language?: string;
  totaltime?: string;
  totaltimesecs?: number;
  url_zip_file?: string;
  url_librivox?: string;
  authors?: RawLibriVoxAuthor[];
  sections?: RawLibriVoxSection[];
}

interface RawLibriVoxResponse {
  books?: RawLibriVoxBook[];
  error?: string;
}

function stripHtml(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function formatAuthors(authors?: RawLibriVoxAuthor[]): string {
  if (!authors || authors.length === 0) return "Unknown Author";
  const names = authors
    .map((a) => `${a.first_name ?? ""} ${a.last_name ?? ""}`.trim())
    .filter(Boolean);
  return names.length > 0 ? names.join(", ") : "Unknown Author";
}

function normalizeBook(raw: RawLibriVoxBook): LibriVoxAudiobook {
  const chapters: LibriVoxChapter[] = (raw.sections ?? [])
    .filter((s) => typeof s.listen_url === "string" && s.listen_url.trim().length > 0)
    .map((s, idx) => ({
      id: String(s.id ?? idx + 1),
      sectionNumber: String(s.section_number ?? idx + 1),
      title: (s.title ?? `Chapter ${idx + 1}`).trim(),
      listenUrl: (s.listen_url ?? "").trim().replace(/^http:\/\//i, "https://"),
      playtimeSeconds: Number(s.playtime ?? 0) || 0,
    }));

  return {
    id: String(raw.id),
    slug: `librivox:${raw.id}`,
    title: (raw.title ?? "Untitled Audiobook").trim(),
    author: formatAuthors(raw.authors),
    description: stripHtml(raw.description ?? ""),
    totalTime: raw.totaltime ?? "",
    totalTimeSecs: Number(raw.totaltimesecs ?? 0) || 0,
    language: raw.language ?? "English",
    zipUrl: (raw.url_zip_file ?? "").trim().replace(/^http:\/\//i, "https://"),
    librivoxUrl: (raw.url_librivox ?? "").trim().replace(/^http:\/\//i, "https://"),
    previewStreamUrl: chapters[0]?.listenUrl,
    chapters,
  };
}

async function fetchLibriVoxQuery(params: URLSearchParams): Promise<RawLibriVoxBook[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(`${LIBRIVOX_API_BASE}?${params.toString()}`, {
      headers: {
        Accept: "application/json",
        "User-Agent": "AlexandriaLibrary/2.0 (personal public-domain library)",
      },
      next: { revalidate: 86400 },
      signal: controller.signal,
    });

    if (res.status === 404) {
      return [];
    }
    if (!res.ok) {
      throw new Error(`LibriVox HTTP ${res.status}`);
    }

    const data = (await res.json()) as RawLibriVoxResponse;
    return Array.isArray(data.books) ? data.books : [];
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireAuthorizedUser(request);
  if (!auth.ok) {
    return auth.response;
  }

  const { searchParams } = request.nextUrl;
  const q = (searchParams.get("q") ?? "").trim();
  const id = (searchParams.get("id") ?? "").trim();
  const limitRaw = Number.parseInt(searchParams.get("limit") ?? "20", 10);
  const limit = Math.min(30, Math.max(1, Number.isFinite(limitRaw) ? limitRaw : 20));

  try {
    let rawBooks: RawLibriVoxBook[] = [];

    if (id && /^\d+$/.test(id)) {
      const params = new URLSearchParams({
        id,
        extended: "1",
        format: "json",
      });
      rawBooks = await fetchLibriVoxQuery(params);
    } else if (q) {
      // LibriVox does not support a unified q= param; query title first, then author if needed
      const titleParams = new URLSearchParams({
        title: `^${q}`,
        extended: "1",
        limit: String(limit),
        format: "json",
      });
      rawBooks = await fetchLibriVoxQuery(titleParams);

      if (rawBooks.length < 4) {
        const authorParams = new URLSearchParams({
          author: q,
          extended: "1",
          limit: String(limit),
          format: "json",
        });
        const byAuthor = await fetchLibriVoxQuery(authorParams);
        const seen = new Set(rawBooks.map((b) => String(b.id)));
        for (const book of byAuthor) {
          if (!seen.has(String(book.id))) {
            seen.add(String(book.id));
            rawBooks.push(book);
          }
        }
      }
    } else {
      // Default browse: recent/popular audiobooks
      const defaultParams = new URLSearchParams({
        extended: "1",
        limit: String(limit),
        format: "json",
      });
      rawBooks = await fetchLibriVoxQuery(defaultParams);
    }

    const filtered = rawBooks
      .map(normalizeBook)
      .filter((b) => b.totalTimeSecs > 0 && b.chapters.length > 0);
    if (!q && !id) {
      filtered.sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
    }
    const audiobooks = filtered.slice(0, limit);
    const payload: LibriVoxSearchResponse = {
      count: audiobooks.length,
      audiobooks,
    };

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return apiError(
      isAbort ? 504 : 502,
      "UPSTREAM_FETCH_FAILED",
      isAbort
        ? "LibriVox search timed out. Please try again."
        : "Failed to reach LibriVox audiobook catalog."
    );
  }
}
