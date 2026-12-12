import fs from "node:fs/promises";
import path from "node:path";
import * as cheerio from "cheerio";
import type { CatalogBook, CatalogData } from "../src/types/catalog";
import {
  normalizeBookUrl,
  parseBook,
  STANDARD_EBOOKS_ORIGIN,
  USER_AGENT,
} from "./lib/parse-book";

const FEED_URL = `${STANDARD_EBOOKS_ORIGIN}/feeds/atom/new-releases`;
const CATALOG_PATH = path.join(process.cwd(), "public", "data", "catalog.json");
const DELAY_MS = 750;
const REQUEST_TIMEOUT_MS = 15_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readExistingCatalog(): Promise<CatalogData> {
  try {
    const raw = await fs.readFile(CATALOG_PATH, "utf8");
    const parsed = JSON.parse(raw) as CatalogData;
    if (Array.isArray(parsed.books)) {
      return parsed;
    }
    throw new Error(
      `Safeguard triggered: ${CATALOG_PATH} does not contain a valid books array.`
    );
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") {
      return {
        updatedAt: new Date().toISOString(),
        count: 0,
        books: [],
      };
    }
    throw err;
  }
}

function isValidCatalogBook(book: CatalogBook): boolean {
  return Boolean(
    book &&
      typeof book.slug === "string" &&
      book.slug.trim().length > 0 &&
      typeof book.title === "string" &&
      book.title.trim().length > 0 &&
      typeof book.author === "string" &&
      book.author.trim().length > 0 &&
      typeof book.epubUrl === "string" &&
      book.epubUrl.startsWith("https://")
  );
}

async function fetchNewReleaseUrls(): Promise<string[]> {
  const response = await fetch(FEED_URL, {
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "application/atom+xml,application/xml,text/xml",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(
      `Failed to fetch Atom feed ${FEED_URL}: HTTP ${response.status} ${response.statusText}`
    );
  }

  const xml = await response.text();
  if (!/<feed[\s>]/i.test(xml)) {
    throw new Error(
      `Safeguard triggered: ${FEED_URL} did not return a valid Atom <feed> document (possible upstream outage).`
    );
  }

  const $ = cheerio.load(xml, { xmlMode: true });
  const urls: string[] = [];

  $("entry").each((_, entry) => {
    const link =
      $(entry).find('link[rel="alternate"][type="text/html"]').attr("href") ??
      $(entry).find('link[rel="alternate"]').attr("href") ??
      $(entry).find("id").text().trim();

    if (link && link.includes("/ebooks/")) {
      const normalized = normalizeBookUrl(link).url;
      if (!urls.includes(normalized)) {
        urls.push(normalized);
      }
    }
  });

  return urls;
}

async function main() {
  const existing = await readExistingCatalog();
  const existingSlugs = new Set(existing.books.map((book) => book.slug));

  console.log(
    `Loaded ${existing.books.length} existing books from ${CATALOG_PATH}.`
  );
  console.log(`Fetching new releases from ${FEED_URL}...`);

  const feedUrls = await fetchNewReleaseUrls();
  const newUrls = feedUrls.filter((url) => {
    const { slug } = normalizeBookUrl(url);
    return !existingSlugs.has(slug);
  });

  if (newUrls.length === 0) {
    console.log("Catalog is already up to date. No new releases found.");
    return;
  }

  console.log(`Found ${newUrls.length} new release(s) to parse.`);
  const newBooks: CatalogBook[] = [];

  for (let i = 0; i < newUrls.length; i++) {
    const url = newUrls[i];
    try {
      const book = await parseBook(url);
      if (!isValidCatalogBook(book)) {
        console.warn(`Skipping invalid parsed book from ${url}`);
      } else {
        newBooks.push(book);
        console.log(`Parsed new release: ${book.title} (${book.author})`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`Failed to parse ${url}: ${message}`);
    }

    if (i < newUrls.length - 1) {
      await sleep(DELAY_MS);
    }
  }

  if (newBooks.length === 0) {
    console.log("No new books were successfully parsed; leaving catalog unchanged.");
    return;
  }

  const mergedBooks = [...newBooks, ...existing.books];
  if (mergedBooks.length <= existing.books.length) {
    throw new Error(
      `Safeguard triggered: merged catalog count (${mergedBooks.length}) did not grow from existing (${existing.books.length}). Leaving ${CATALOG_PATH} untouched.`
    );
  }
  const updatedCatalog: CatalogData = {
    updatedAt: new Date().toISOString(),
    count: mergedBooks.length,
    books: mergedBooks,
  };

  await fs.mkdir(path.dirname(CATALOG_PATH), { recursive: true });
  await fs.writeFile(
    CATALOG_PATH,
    `${JSON.stringify(updatedCatalog, null, 2)}\n`,
    "utf8"
  );

  console.log(
    `Prepended ${newBooks.length} new book(s). Catalog now has ${mergedBooks.length} books.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
