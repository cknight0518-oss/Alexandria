import { NextResponse, type NextRequest } from "next/server";
import { apiError } from "@/lib/api-error";
import { requireAuthorizedUser } from "@/lib/auth-guard";
import type { GutenbergBook, GutenbergSearchResponse } from "@/types/literature";

export const runtime = "nodejs";

const GUTENDEX_API_BASE = "https://gutendex.com/books";
const FETCH_TIMEOUT_MS = 10_000;

interface GutendexAuthor {
  name: string;
}

interface GutendexRawBook {
  id: number;
  title: string;
  authors: GutendexAuthor[];
  subjects: string[];
  bookshelves: string[];
  languages: string[];
  download_count: number;
  formats: Record<string, string>;
}

interface GutendexRawResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: GutendexRawBook[];
}

function normalizeGutenbergAuthor(raw?: string): string {
  if (!raw) return "Unknown Author";
  const trimmed = raw.trim();
  if (!trimmed.includes(",")) return trimmed;
  const parts = trimmed.split(",").map((p) => p.trim());
  if (parts.length >= 2 && parts[0] && parts[1]) {
    return `${parts[1]} ${parts[0]}`.replace(/\s+/g, " ").trim();
  }
  return trimmed;
}

function pickEpubUrls(book: GutendexRawBook): {
  epubUrl: string | null;
  epubNoImagesUrl?: string;
} {
  const formats = book.formats ?? {};
  const primary = formats["application/epub+zip"] ?? null;
  if (!primary) return { epubUrl: null };

  const safePrimary = primary.replace(/^http:\/\//i, "https://");
  const noImagesUrl = `https://www.gutenberg.org/ebooks/${book.id}.epub.noimages`;

  return {
    epubUrl: safePrimary,
    epubNoImagesUrl: noImagesUrl,
  };
}

export async function GET(request: NextRequest) {
  const auth = await requireAuthorizedUser(request);
  if (!auth.ok) {
    return auth.response;
  }

  const { searchParams } = request.nextUrl;
  const q = (searchParams.get("q") ?? "").trim();
  const topic = (searchParams.get("topic") ?? "").trim();
  const lang = (searchParams.get("lang") ?? "en").trim();
  const pageRaw = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? pageRaw : 1;

  const upstreamParams = new URLSearchParams();
  if (q) upstreamParams.set("search", q);
  if (topic) upstreamParams.set("topic", topic);
  if (lang && lang !== "all") upstreamParams.set("languages", lang);
  upstreamParams.set("page", String(page));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(`${GUTENDEX_API_BASE}?${upstreamParams.toString()}`, {
      headers: {
        Accept: "application/json",
        "User-Agent": "AlexandriaLibrary/2.0 (personal public-domain library)",
      },
      next: { revalidate: 86400 },
      signal: controller.signal,
    });

    if (!res.ok) {
      return apiError(
        502,
        "EPUB_FETCH_FAILED",
        `Project Gutenberg catalog (Gutendex) returned HTTP ${res.status}.`
      );
    }

    const raw = (await res.json()) as GutendexRawResponse;
    const books: GutenbergBook[] = [];

    for (const item of raw.results ?? []) {
      const { epubUrl, epubNoImagesUrl } = pickEpubUrls(item);
      if (!epubUrl) continue;

      const author =
        item.authors?.length > 0
          ? item.authors.map((a) => normalizeGutenbergAuthor(a.name)).join(", ")
          : "Unknown Author";

      books.push({
        slug: `gutenberg:${item.id}`,
        gutenbergId: item.id,
        title: (item.title ?? "Untitled").trim(),
        author,
        subjects: (item.subjects ?? []).slice(0, 6),
        bookshelves: (item.bookshelves ?? []).slice(0, 4),
        languages: item.languages ?? ["en"],
        downloadCount: item.download_count ?? 0,
        epubUrl,
        ...(epubNoImagesUrl ? { epubNoImagesUrl } : {}),
      });
    }

    const payload: GutenbergSearchResponse = {
      count: raw.count ?? books.length,
      page,
      hasNext: Boolean(raw.next),
      hasPrev: Boolean(raw.previous),
      books,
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
      504,
      "EPUB_FETCH_FAILED",
      isAbort
        ? "Project Gutenberg search timed out. Please try again."
        : "Failed to reach Project Gutenberg search service."
    );
  } finally {
    clearTimeout(timer);
  }
}
