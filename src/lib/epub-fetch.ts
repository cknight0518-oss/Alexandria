import { ResponseTooLargeError, readBodyWithLimit } from "@/lib/http";
import type { DeliverBookInput } from "@/types/deliver";

const STANDARD_EBOOKS_ORIGIN = "https://standardebooks.org";
const EPUB_FETCH_TIMEOUT_MS = 15_000;
const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024;
const USER_AGENT =
  "AlexandriaLibrary/1.0 (+https://github.com/alexandria; personal Kindle delivery)";

export class EpubFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EpubFetchError";
  }
}

export interface FetchedEpub {
  book: DeliverBookInput;
  filename: string;
  buffer: Buffer;
}

export function sanitizeEpubFilename(author: string, title: string): string {
  const combined = `${author} - ${title}`
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "");

  const safeBase = (combined || "Standard Ebook").slice(0, 180).trim();
  return `${safeBase}.epub`;
}

export function ensureDownloadQuery(rawUrl: string): string {
  const url = new URL(rawUrl, STANDARD_EBOOKS_ORIGIN);
  url.searchParams.set("source", "download");
  return url.toString();
}

function looksLikeHtml(buffer: Buffer): boolean {
  const head = buffer.subarray(0, 128).toString("utf8").trimStart().toLowerCase();
  return (
    head.startsWith("<!doctype html") ||
    head.startsWith("<html") ||
    head.startsWith("<?xml")
  );
}

export function extractMetaRefreshEpubUrl(html: string): string | null {
  const match = html.match(
    /<meta[^>]*http-equiv=["']refresh["'][^>]*content=["'][^"']*url=([^"';\s>]+)[^"']*["']/i
  );
  if (!match?.[1]) return null;
  try {
    const resolved = new URL(match[1].replace(/&amp;/g, "&"), STANDARD_EBOOKS_ORIGIN);
    if (
      resolved.origin !== STANDARD_EBOOKS_ORIGIN ||
      !resolved.pathname.startsWith("/ebooks/")
    ) {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

export function isValidEpubBinary(
  buffer: Buffer,
  contentType: string | null
): boolean {
  if (buffer.length < 4) return false;
  if (looksLikeHtml(buffer)) return false;

  const hasZipMagic = buffer[0] === 0x50 && buffer[1] === 0x4b;
  const hasEpubContentType =
    contentType?.toLowerCase().includes("application/epub+zip") ?? false;

  return hasZipMagic || hasEpubContentType;
}

export function extractCompatibleEpubHref(html: string): string | null {
  const regex = /href=["']([^"']+\.epub(?:\?[^"']*)?)["']/gi;
  const candidates: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(html)) !== null) {
    candidates.push(match[1].trim());
  }

  if (candidates.length === 0) return null;

  const compatible = candidates.find((href) => {
    const pathOnly = href.split("?")[0].toLowerCase();
    return (
      pathOnly.endsWith(".epub") &&
      !pathOnly.endsWith("_advanced.epub") &&
      !pathOnly.endsWith(".kepub.epub")
    );
  });

  const chosen = compatible ?? candidates[0];
  return ensureDownloadQuery(chosen);
}

async function fetchWithTimeout(
  url: string,
  accept: string
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EPUB_FETCH_TIMEOUT_MS);

  try {
    return await fetch(url, {
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        Accept: accept,
      },
      redirect: "follow",
      cache: "no-store",
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function downloadEpubCandidate(
  url: string,
  allowMetaRefresh = true
): Promise<Buffer | null> {
  const response = await fetchWithTimeout(
    url,
    "application/epub+zip, application/octet-stream, */*"
  );
  if (!response.ok) {
    return null;
  }

  const buffer = await readBodyWithLimit(response, MAX_DOCUMENT_BYTES);
  const contentType = response.headers.get("content-type");

  if (isValidEpubBinary(buffer, contentType)) {
    return buffer;
  }

  // Standard Ebooks serves a "Your Download Has Started!" XHTML page with a
  // 0-second <meta http-equiv="refresh" content="0; url=...?download-token=...">
  if (allowMetaRefresh && looksLikeHtml(buffer)) {
    const html = buffer.toString("utf8");
    const refreshUrl = extractMetaRefreshEpubUrl(html);
    if (refreshUrl) {
      return downloadEpubCandidate(refreshUrl, false);
    }
  }

  return null;
}

function isGutenbergBook(book: DeliverBookInput): boolean {
  return (
    book.slug.startsWith("gutenberg:") ||
    book.epubUrl.startsWith("https://www.gutenberg.org/") ||
    book.epubUrl.startsWith("https://gutenberg.pglaf.org/")
  );
}

function extractGutenbergId(book: DeliverBookInput): string | null {
  if (book.slug.startsWith("gutenberg:")) {
    const id = book.slug.slice("gutenberg:".length).trim();
    if (/^\d+$/.test(id)) return id;
  }
  const match = book.epubUrl.match(/(?:ebooks|epub)\/(\d+)/i);
  return match?.[1] ?? null;
}

function buildGutenbergCandidates(
  book: DeliverBookInput,
  preferNoImages = false
): string[] {
  const id = extractGutenbergId(book);
  const candidates: string[] = [];

  if (preferNoImages) {
    if (book.fallbackEpubUrl) candidates.push(book.fallbackEpubUrl);
    if (id) {
      candidates.push(`https://www.gutenberg.org/ebooks/${id}.epub.noimages`);
      candidates.push(`https://gutenberg.pglaf.org/cache/epub/${id}/pg${id}.epub`);
      candidates.push(`https://www.gutenberg.org/cache/epub/${id}/pg${id}.epub`);
    }
  } else {
    candidates.push(book.epubUrl);
    if (id) {
      candidates.push(`https://gutenberg.pglaf.org/cache/epub/${id}/pg${id}-images.epub`);
      candidates.push(`https://www.gutenberg.org/cache/epub/${id}/pg${id}-images.epub`);
      candidates.push(`https://www.gutenberg.org/ebooks/${id}.epub.noimages`);
      candidates.push(`https://gutenberg.pglaf.org/cache/epub/${id}/pg${id}.epub`);
    }
    if (book.fallbackEpubUrl) candidates.push(book.fallbackEpubUrl);
  }

  return Array.from(new Set(candidates));
}

function isValidPdfBinary(
  buffer: Buffer,
  contentType: string | null
): boolean {
  if (buffer.length < 5) return false;
  if (looksLikeHtml(buffer)) return false;
  const hasPdfMagic =
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d; // %PDF-
  const hasPdfMime =
    contentType?.toLowerCase().includes("application/pdf") ?? false;
  return hasPdfMagic || hasPdfMime;
}

function isMutopiaPdfBook(book: DeliverBookInput): boolean {
  return (
    book.slug.startsWith("mutopia:") ||
    book.epubUrl.startsWith("https://www.mutopiaproject.org/ftp/")
  );
}

/**
 * Fetches a verified EPUB (Standard Ebooks / Project Gutenberg) or Mutopia PDF score.
 * - For Standard Ebooks: ensures ?source=download, verifies EPUB/ZIP integrity,
 *   and falls back to scraping the canonical book page if needed.
 * - For Project Gutenberg: tries primary URL + pglaf mirror + noimages fallback.
 * - For Mutopia: downloads and verifies the PDF binary.
 */
export async function fetchVerifiedDocument(
  book: DeliverBookInput,
  options?: { preferNoImages?: boolean }
): Promise<FetchedEpub> {
  if (isMutopiaPdfBook(book)) {
    const base = sanitizeEpubFilename(book.author, book.title).replace(
      /\.epub$/i,
      ""
    );
    const filename = `${base}.pdf`;
    const response = await fetchWithTimeout(
      book.epubUrl,
      "application/pdf, application/octet-stream, */*"
    );
    if (!response.ok) {
      throw new EpubFetchError(
        `Could not download Mutopia PDF score for "${book.title}" (HTTP ${response.status}).`
      );
    }
    let buffer: Buffer;
    try {
      buffer = await readBodyWithLimit(response, MAX_DOCUMENT_BYTES);
    } catch (err) {
      if (err instanceof ResponseTooLargeError) {
        throw new EpubFetchError(
          `Mutopia PDF score for "${book.title}" exceeds the 50 MB size limit.`
        );
      }
      throw err;
    }
    if (!isValidPdfBinary(buffer, response.headers.get("content-type"))) {
      throw new EpubFetchError(
        `Downloaded score for "${book.title}" failed PDF verification.`
      );
    }
    return { book, filename, buffer };
  }

  const filename = sanitizeEpubFilename(book.author, book.title);

  if (isGutenbergBook(book)) {
    const candidates = buildGutenbergCandidates(book, options?.preferNoImages);
    for (const candidateUrl of candidates) {
      try {
        const buffer = await downloadEpubCandidate(candidateUrl, false);
        if (buffer) {
          return { book, filename, buffer };
        }
      } catch {
        // Try next Gutenberg mirror/variant
      }
    }
    throw new EpubFetchError(
      `Could not download EPUB for "${book.title}" from Project Gutenberg or its mirrors.`
    );
  }

  const primaryUrl = ensureDownloadQuery(book.epubUrl);

  try {
    const primaryBuffer = await downloadEpubCandidate(primaryUrl);
    if (primaryBuffer) {
      return { book, filename, buffer: primaryBuffer };
    }
  } catch {
    // Fall through to book page fallback
  }

  // Fallback: scrape the book page for the compatible EPUB href
  const bookPageUrl = `${STANDARD_EBOOKS_ORIGIN}/ebooks/${book.slug.replace(/^\/+/, "")}`;
  let fallbackUrl: string | null = null;

  try {
    const pageRes = await fetchWithTimeout(
      bookPageUrl,
      "text/html,application/xhtml+xml"
    );
    if (!pageRes.ok) {
      throw new EpubFetchError(
        `Could not load Standard Ebooks page for "${book.title}" (HTTP ${pageRes.status}).`
      );
    }
    const html = await pageRes.text();
    fallbackUrl = extractCompatibleEpubHref(html);
  } catch (err) {
    if (err instanceof EpubFetchError) throw err;
    throw new EpubFetchError(
      `Failed to fetch fallback page for "${book.title}".`
    );
  }

  if (!fallbackUrl) {
    throw new EpubFetchError(
      `No compatible EPUB download link found for "${book.title}".`
    );
  }

  try {
    const fallbackBuffer = await downloadEpubCandidate(fallbackUrl);
    if (!fallbackBuffer) {
      throw new EpubFetchError(
        `Downloaded file for "${book.title}" failed EPUB/ZIP binary verification.`
      );
    }
    return { book, filename, buffer: fallbackBuffer };
  } catch (err) {
    if (err instanceof EpubFetchError) throw err;
    throw new EpubFetchError(
      `Failed to download EPUB binary for "${book.title}".`
    );
  }
}
