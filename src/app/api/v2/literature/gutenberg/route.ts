import { NextResponse, type NextRequest } from "next/server";
import { apiError } from "@/lib/api-error";
import { requireAuthorizedUser } from "@/lib/auth-guard";
import type { GutenbergBook, GutenbergSearchResponse } from "@/types/literature";

export const runtime = "nodejs";

const GUTENBERG_OPDS_BASE = "https://www.gutenberg.org/ebooks/search.opds/";
const FETCH_TIMEOUT_MS = 10_000;
const PAGE_SIZE = 25;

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
      return apiError(
        502,
        "EPUB_FETCH_FAILED",
        `Project Gutenberg catalog returned HTTP ${res.status}.`
      );
    }

    const xml = await res.text();
    const { books, hasNext } = parseOpdsEntries(xml, topic);

    const payload: GutenbergSearchResponse = {
      count: books.length,
      page,
      hasNext,
      hasPrev: page > 1,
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
      isAbort ? 504 : 502,
      "EPUB_FETCH_FAILED",
      isAbort
        ? "Project Gutenberg search timed out. Please try again."
        : "Failed to reach Project Gutenberg search service."
    );
  } finally {
    clearTimeout(timer);
  }
}
