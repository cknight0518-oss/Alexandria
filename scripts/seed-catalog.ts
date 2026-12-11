import fs from "node:fs/promises";
import path from "node:path";
import * as cheerio from "cheerio";
import type { CatalogBook, CatalogData } from "../src/types/catalog";
import {
  parseBook,
  STANDARD_EBOOKS_ORIGIN,
  USER_AGENT,
} from "./lib/parse-book";

const DELAY_MS = 750;
const CATALOG_PATH = path.join(process.cwd(), "public", "data", "catalog.json");

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseLimitArg(): number | null {
  const idx = process.argv.indexOf("--limit");
  if (idx !== -1 && process.argv[idx + 1]) {
    const val = Number.parseInt(process.argv[idx + 1], 10);
    if (Number.isFinite(val) && val > 0) {
      return val;
    }
  }
  return null;
}

async function fetchListingPage(page: number): Promise<string[]> {
  const url = `${STANDARD_EBOOKS_ORIGIN}/ebooks?page=${page}&per-page=48`;
  const response = await fetch(url, {
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "text/html,application/xhtml+xml",
    },
    redirect: "follow",
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch listing page ${page}: HTTP ${response.status}`);
  }

  const html = await response.text();
  const $ = cheerio.load(html);
  const urls: string[] = [];

  $('ol.ebooks-list li a[href^="/ebooks/"]').each((_, el) => {
    const href = $(el).attr("href");
    if (!href || href.includes("/downloads/")) return;
    // Book URLs always have at least /ebooks/<author>/<title> (3+ path segments).
    // Author listing links only have 2 segments (/ebooks/<author>) and must be excluded.
    const cleanPath = href.split("?")[0].replace(/^\/+|\/+$/g, "");
    const segments = cleanPath.split("/");
    if (segments.length >= 3 && segments[0] === "ebooks") {
      const fullUrl = new URL(`/${cleanPath}`, STANDARD_EBOOKS_ORIGIN).toString();
      if (!urls.includes(fullUrl)) {
        urls.push(fullUrl);
      }
    }
  });

  return urls;
}

async function collectAllBookUrls(limit: number | null): Promise<string[]> {
  const seen = new Set<string>();
  const allUrls: string[] = [];
  let page = 1;

  while (true) {
    console.log(`Fetching catalog listing page ${page}...`);
    const pageUrls = await fetchListingPage(page);

    if (pageUrls.length === 0) {
      break;
    }

    let addedOnPage = 0;
    for (const url of pageUrls) {
      if (!seen.has(url)) {
        seen.add(url);
        allUrls.push(url);
        addedOnPage++;
        if (limit !== null && allUrls.length >= limit) {
          return allUrls;
        }
      }
    }

    if (addedOnPage === 0) {
      break;
    }

    page++;
    await sleep(DELAY_MS);
  }

  return allUrls;
}

async function main() {
  const limit = parseLimitArg();
  console.log(
    limit
      ? `Starting Standard Ebooks backfill (limit: ${limit} books)...`
      : "Starting full Standard Ebooks catalog backfill..."
  );

  const bookUrls = await collectAllBookUrls(limit);
  console.log(`Collected ${bookUrls.length} book URLs. Parsing individual pages...`);

  const books: CatalogBook[] = [];
  const failures: Array<{ url: string; error: string }> = [];

  for (let i = 0; i < bookUrls.length; i++) {
    const url = bookUrls[i];
    try {
      const book = await parseBook(url);
      books.push(book);
      if ((i + 1) % 25 === 0 || i + 1 === bookUrls.length) {
        console.log(`Parsed ${i + 1}/${bookUrls.length}: ${book.title} (${book.author})`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`Failed to parse ${url}: ${message}`);
      failures.push({ url, error: message });
    }

    if (i < bookUrls.length - 1) {
      await sleep(DELAY_MS);
    }
  }

  const catalog: CatalogData = {
    updatedAt: new Date().toISOString(),
    count: books.length,
    books,
  };

  await fs.mkdir(path.dirname(CATALOG_PATH), { recursive: true });
  await fs.writeFile(CATALOG_PATH, `${JSON.stringify(catalog, null, 2)}\n`, "utf8");

  console.log(`Wrote ${books.length} books to ${CATALOG_PATH}.`);
  if (failures.length > 0) {
    console.warn(`Encountered ${failures.length} failures during backfill.`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
