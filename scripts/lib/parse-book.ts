import * as cheerio from "cheerio";
import type { CatalogBook, CatalogMood } from "../../src/types/catalog";

export const STANDARD_EBOOKS_ORIGIN = "https://standardebooks.org";

export const USER_AGENT =
  "AlexandriaCatalogBot/1.0 (+https://github.com/alexandria; personal public-domain library)";

const MOOD_RULES: Array<{ mood: CatalogMood; patterns: RegExp[] }> = [
  {
    mood: "Swashbuckling",
    patterns: [
      /\badventure\b/i,
      /\bpirate/i,
      /\bsea stor/i,
      /\bsailor/i,
      /\bshipwreck/i,
      /\bvoyage\b/i,
      /\bsword/i,
      /\bquest\b/i,
      /\bwestern\b/i,
      /\bfrontier\b/i,
      /\bchivalr/i,
      /\bknight/i,
      /\btreasure\b/i,
      /\bduel\b/i,
      /\bheroic\b/i,
      /\bmercenar/i,
      /\bmusketeer/i,
    ],
  },
  {
    mood: "Dark & Atmospheric",
    patterns: [
      /\bhorror\b/i,
      /\bgothic\b/i,
      /\bghost/i,
      /\bsupernatural\b/i,
      /\bmacabre\b/i,
      /\bhaunt/i,
      /\bvampire\b/i,
      /\bmonster\b/i,
      /\bominous\b/i,
      /\bsinister\b/i,
      /\bdread\b/i,
      /\bmadness\b/i,
      /\bnightmare\b/i,
      /\beerie\b/i,
      /\bcurse\b/i,
      /\bcursed\b/i,
      /\bspectral\b/i,
    ],
  },
  {
    mood: "Sleuth & Suspense",
    patterns: [
      /\bdetective\b/i,
      /\bmystery\b/i,
      /\bmysteries\b/i,
      /\bcrime\b/i,
      /\bcriminal\b/i,
      /\bmurder\b/i,
      /\bwhodunit\b/i,
      /\bspy\b/i,
      /\bespionage\b/i,
      /\bthriller\b/i,
      /\bsuspense\b/i,
      /\bnoir\b/i,
      /\binvestigat/i,
      /\bsleuth\b/i,
      /\bconspirac/i,
      /\bheist\b/i,
      /\bblackmail\b/i,
    ],
  },
  {
    mood: "Whimsical & Cozy",
    patterns: [
      /\bchildren[’']?s\b/i,
      /\bfairy tale/i,
      /\bwhimsical\b/i,
      /\blighthearted\b/i,
      /\bcharming\b/i,
      /\bpastoral\b/i,
      /\bcozy\b/i,
      /\bdelightful\b/i,
      /\bnonsense\b/i,
      /\bfable/i,
      /\bchristmas\b/i,
      /\bcottage\b/i,
      /\bgarden\b/i,
      /\bwoodland\b/i,
    ],
  },
  {
    mood: "Sharp & Satirical",
    patterns: [
      /\bsatire\b/i,
      /\bsatirical\b/i,
      /\bcomedy\b/i,
      /\bcomic\b/i,
      /\bhumor\b/i,
      /\bhumour\b/i,
      /\bwit\b/i,
      /\bwitty\b/i,
      /\bironic\b/i,
      /\birony\b/i,
      /\bfarce\b/i,
      /\bparody\b/i,
      /\blampoon/i,
      /\bmockery\b/i,
      /\bsarcas/i,
      /\babsurd\b/i,
    ],
  },
  {
    mood: "Romantic & Heartfelt",
    patterns: [
      /\bromance\b/i,
      /\bromantic\b/i,
      /\bcourtship\b/i,
      /\bmarriage\b/i,
      /\bmarry\b/i,
      /\blove stor/i,
      /\bheartbreak/i,
      /\bdevotion\b/i,
      /\bdomestic\b/i,
      /\bmanners\b/i,
      /\bfamily\b/i,
      /\bsister/i,
      /\bheiress\b/i,
      /\bsuitor/i,
      /\baffection\b/i,
      /\bpassion\b/i,
    ],
  },
  {
    mood: "Mind-Bending",
    patterns: [
      /\bscience fiction\b/i,
      /\bsci-fi\b/i,
      /\bspeculative\b/i,
      /\bdystopi/i,
      /\butopi/i,
      /\bweird fiction\b/i,
      /\bsurreal/i,
      /\btime travel\b/i,
      /\binterplanetary\b/i,
      /\bspacecraft\b/i,
      /\balien\b/i,
      /\bparadox\b/i,
      /\bdimension\b/i,
      /\bautomaton\b/i,
      /\bexperiment\b/i,
      /\bpsychological\b/i,
      /\bhallucinat/i,
    ],
  },
  {
    mood: "Mythic & Enchanted",
    patterns: [
      /\bfantasy\b/i,
      /\bmythology\b/i,
      /\bmythic\b/i,
      /\blegend\b/i,
      /\blegends\b/i,
      /\bfolklore\b/i,
      /\bmagic\b/i,
      /\bmagical\b/i,
      /\belfland\b/i,
      /\botherworld/i,
      /\bdragon\b/i,
      /\bsorcer/i,
      /\bwitch\b/i,
      /\bgods\b/i,
      /\bfolk tale/i,
      /\benchant/i,
      /\bepic poem/i,
    ],
  },
  {
    mood: "Epic History",
    patterns: [
      /\bhistory\b/i,
      /\bhistorical\b/i,
      /\bwar\b/i,
      /\bempire\b/i,
      /\bimperi/i,
      /\brevolution\b/i,
      /\bancient\b/i,
      /\bmedieval\b/i,
      /\broman\b/i,
      /\bgreek\b/i,
      /\bcivilization\b/i,
      /\bdynasty\b/i,
      /\bchronicle\b/i,
      /\bconquest\b/i,
      /\bpolitics\b/i,
      /\bpolitical\b/i,
      /\bbattle\b/i,
    ],
  },
  {
    mood: "Wanderlust & Discovery",
    patterns: [
      /\btravel\b/i,
      /\btravelogue/i,
      /\bexpedition\b/i,
      /\bexplor/i,
      /\bwilderness\b/i,
      /\bautobiography\b/i,
      /\bbiography\b/i,
      /\bmemoir/i,
      /\bjourney\b/i,
      /\bmountain/i,
      /\barctic\b/i,
      /\bdesert\b/i,
      /\bnaturalist\b/i,
      /\bwandering\b/i,
      /\bpilgrimage\b/i,
    ],
  },
  {
    mood: "Lyrical & Poetic",
    patterns: [
      /\bpoetry\b/i,
      /\bpoems\b/i,
      /\bpoetic\b/i,
      /\bverse\b/i,
      /\bdrama\b/i,
      /\btraged/i,
      /\btragic\b/i,
      /\bplaywright\b/i,
      /\bsonnet/i,
      /\blyric/i,
      /\bmelanchol/i,
      /\belegy\b/i,
      /\bballad/i,
    ],
  },
  {
    mood: "Philosophical & Reflective",
    patterns: [
      /\bphilosophy\b/i,
      /\bphilosophical\b/i,
      /\bspirituality\b/i,
      /\bethics\b/i,
      /\bmoral\b/i,
      /\breligion\b/i,
      /\btheology\b/i,
      /\bessay/i,
      /\bmeditation/i,
      /\bintrospect/i,
      /\bexistential/i,
      /\bhuman nature\b/i,
      /\bsolitude\b/i,
      /\bmetaphysic/i,
      /\bdiscourse\b/i,
      /\btreatise\b/i,
    ],
  },
];

export function deriveMoods(
  subjects: string[],
  description: string
): CatalogMood[] {
  const haystack = `${subjects.join(" ")} ${description}`;
  const matched: CatalogMood[] = [];

  for (const rule of MOOD_RULES) {
    if (rule.patterns.some((pattern) => pattern.test(haystack))) {
      matched.push(rule.mood);
    }
  }

  if (matched.length === 0) {
    matched.push("Philosophical & Reflective");
  }

  return matched;
}

export function normalizeBookUrl(bookUrlOrSlug: string): {
  url: string;
  slug: string;
} {
  let urlObj: URL;
  if (/^https?:\/\//i.test(bookUrlOrSlug)) {
    urlObj = new URL(bookUrlOrSlug);
  } else {
    const cleaned = bookUrlOrSlug.replace(/^\/+/, "").replace(/^ebooks\//, "");
    urlObj = new URL(`/ebooks/${cleaned}`, STANDARD_EBOOKS_ORIGIN);
  }

  const pathname = urlObj.pathname.replace(/\/+$/, "");
  const slug = pathname.replace(/^\/ebooks\//, "");
  if (!slug) {
    throw new Error(`Unable to derive slug from book URL: ${bookUrlOrSlug}`);
  }

  return {
    url: `${STANDARD_EBOOKS_ORIGIN}/ebooks/${slug}`,
    slug,
  };
}

export function normalizeEpubUrl(rawHref: string): string {
  const url = new URL(rawHref, STANDARD_EBOOKS_ORIGIN);
  url.searchParams.set("source", "download");
  return url.toString();
}

export function extractCompatibleEpubUrl($: cheerio.CheerioAPI): string {
  const candidates: string[] = [];

  $('a[href*=".epub"]').each((_, el) => {
    const href = $(el).attr("href");
    if (href) {
      candidates.push(href.trim());
    }
  });

  // Prefer the standard compatible .epub (exclude _advanced.epub and .kepub.epub)
  const compatible = candidates.find((href) => {
    const pathOnly = href.split("?")[0].toLowerCase();
    return (
      pathOnly.endsWith(".epub") &&
      !pathOnly.endsWith("_advanced.epub") &&
      !pathOnly.endsWith(".kepub.epub")
    );
  });

  const chosen = compatible ?? candidates[0];
  if (!chosen) {
    throw new Error("Could not find a compatible .epub download link on page");
  }

  return normalizeEpubUrl(chosen);
}

function cleanWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function extractTitle($: cheerio.CheerioAPI): string {
  const selectors = [
    'article h1[property="schema:name"]',
    "article header h1",
    "main h1",
    "h1",
  ];

  for (const selector of selectors) {
    const text = cleanWhitespace($(selector).first().text());
    if (text) return text;
  }

  const ogTitle = cleanWhitespace(
    $('meta[property="og:title"]').attr("content") ?? ""
  );
  if (ogTitle) {
    return ogTitle.replace(/\s*-\s*Standard Ebooks$/i, "").trim();
  }

  throw new Error("Could not extract title from book page");
}

function extractAuthor($: cheerio.CheerioAPI): string {
  const authors: string[] = [];

  $('p.author [property="schema:name"], p.author a, [property="schema:author"] [property="schema:name"]').each(
    (_, el) => {
      const name = cleanWhitespace($(el).text());
      if (name && !authors.includes(name)) {
        authors.push(name);
      }
    }
  );

  if (authors.length > 0) {
    return authors.join(", ");
  }

  const authorText = cleanWhitespace($("p.author").first().text());
  if (authorText) {
    return authorText.replace(/^by\s+/i, "").trim();
  }

  const metaAuthor = cleanWhitespace(
    $('meta[name="author"]').attr("content") ?? ""
  );
  if (metaAuthor) {
    return metaAuthor;
  }

  return "Anonymous";
}

function extractDescription($: cheerio.CheerioAPI): string {
  const descriptionParagraphs: string[] = [];

  const descSection = $("#description, section#description").first().clone();
  descSection.find("aside, .donation").remove();

  descSection.find("p").each((_, el) => {
    const text = cleanWhitespace($(el).text());
    if (text) {
      descriptionParagraphs.push(text);
    }
  });

  if (descriptionParagraphs.length > 0) {
    return descriptionParagraphs.join(" ");
  }

  const schemaDesc = cleanWhitespace(
    $('[property="schema:description"]').first().text()
  );
  if (schemaDesc) {
    return schemaDesc;
  }

  const metaDesc = cleanWhitespace(
    $('meta[property="og:description"]').attr("content") ??
      $('meta[name="description"]').attr("content") ??
      ""
  );
  return metaDesc;
}

function extractSubjects($: cheerio.CheerioAPI): string[] {
  const subjects: string[] = [];

  $("ul.tags li a, ul.tags a, a[property='schema:about']").each((_, el) => {
    const label = cleanWhitespace($(el).text());
    if (label && !subjects.includes(label)) {
      subjects.push(label);
    }
  });

  return subjects;
}

function extractWordCount($: cheerio.CheerioAPI): number {
  const readingEaseText = $("#reading-ease, section#reading-ease, #details, section#details").text();
  const match = readingEaseText.match(/([\d,]+)\s+words\b/i);
  if (match) {
    const parsed = Number.parseInt(match[1].replace(/,/g, ""), 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }

  const bodyMatch = $("body").text().match(/([\d,]+)\s+words\b/i);
  if (bodyMatch) {
    const parsed = Number.parseInt(bodyMatch[1].replace(/,/g, ""), 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }

  return 0;
}

function extractCoverUrl($: cheerio.CheerioAPI): string {
  const coverImg =
    $('img[src*="/images/covers/"][src$="/cover.jpg"]').first().attr("src") ??
    $('img[src*="/images/covers/"][src*="cover.jpg"]').first().attr("src") ??
    $('meta[property="og:image"]').attr("content") ??
    $('img[property="schema:image"]').first().attr("src") ??
    $('img[src*="/images/covers/"]').first().attr("src");

  if (!coverImg) {
    throw new Error("Could not extract coverUrl from book page");
  }

  return new URL(coverImg, STANDARD_EBOOKS_ORIGIN).toString();
}

function extractPublishedAt($: cheerio.CheerioAPI): string {
  const schemaMetaDate = $('meta[property="schema:datePublished"]')
    .first()
    .attr("content");
  if (schemaMetaDate) {
    const isoDate = schemaMetaDate.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      return isoDate;
    }
  }

  const timeAttr =
    $('time[property="schema:datePublished"]').first().attr("datetime") ??
    $("section#details time, #details time").first().attr("datetime");

  if (timeAttr) {
    const isoDate = timeAttr.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      return isoDate;
    }
  }

  const metaDate = $('meta[property="article:published_time"]').attr("content");
  if (metaDate) {
    const isoDate = metaDate.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      return isoDate;
    }
  }

  // Fallback: look for "Released <Month Day, Year>" in details/history text
  const detailsText = $("#details, section#details, #history, section#history").text();
  const releasedMatch = detailsText.match(
    /(?:released|published)\s+([A-Z][a-z]+\s+\d{1,2},\s+\d{4})/i
  );
  if (releasedMatch) {
    const parsed = new Date(releasedMatch[1]);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }

  return new Date().toISOString().slice(0, 10);
}

export function parseBookHtml(html: string, bookUrlOrSlug: string): CatalogBook {
  const { slug } = normalizeBookUrl(bookUrlOrSlug);
  const $ = cheerio.load(html);

  const title = extractTitle($);
  const author = extractAuthor($);
  const description = extractDescription($);
  const subjects = extractSubjects($);
  const wordCount = extractWordCount($);
  const coverUrl = extractCoverUrl($);
  const epubUrl = extractCompatibleEpubUrl($);
  const publishedAt = extractPublishedAt($);

  const estimatedPages = Math.max(1, Math.round(wordCount / 275));
  const readingTimeMinutes = Math.max(1, Math.round(wordCount / 250));
  const moods = deriveMoods(subjects, description);

  return {
    slug,
    title,
    author,
    description,
    subjects,
    moods,
    wordCount,
    estimatedPages,
    readingTimeMinutes,
    coverUrl,
    epubUrl,
    publishedAt,
  };
}

export async function parseBook(
  bookUrlOrSlug: string,
  options?: { timeoutMs?: number }
): Promise<CatalogBook> {
  const { url } = normalizeBookUrl(bookUrlOrSlug);
  const timeoutMs = options?.timeoutMs ?? 15_000;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(
        `Failed to fetch ${url}: HTTP ${response.status} ${response.statusText}`
      );
    }

    const html = await response.text();
    return parseBookHtml(html, url);
  } finally {
    clearTimeout(timer);
  }
}
