import fs from "node:fs/promises";
import path from "node:path";
import * as cheerio from "cheerio";
import { extractComposerLastName } from "../src/lib/music-match";
import type { MutopiaCatalog, MutopiaScore } from "../src/types/music";

const MUTOPIA_TABLE_URL =
  "https://www.mutopiaproject.org/cgibin/make-table.cgi";
const OUTPUT_PATH = path.join(
  process.cwd(),
  "public",
  "data",
  "mutopia-catalog.json"
);

function categorizeInstrument(raw: string): string {
  const hay = raw.toLowerCase();
  if (/(piano|fortepiano)/.test(hay)) return "Piano";
  if (/(guitar|lute|ukulele|mandolin|harp)/.test(hay)) return "Guitar & Lute";
  if (/(organ|harpsichord|clavichord)/.test(hay)) return "Organ & Harpsichord";
  if (/(voice|choir|choral|soprano|alto|tenor|bass|hymn|vocal|satb)/.test(hay)) {
    return "Vocal & Choral";
  }
  if (/(orchestra|symphon|concerto)/.test(hay)) return "Orchestral";
  if (/(violin|viola|cello|string|quartet|trio|chamber)/.test(hay)) {
    return "Strings & Chamber";
  }
  if (/(flute|clarinet|oboe|bassoon|horn|trumpet|trombone|brass|wind|recorder|sax)/.test(hay)) {
    return "Woodwinds & Brass";
  }
  return "Piano";
}

async function fetchMutopiaPage(startAt: number): Promise<MutopiaScore[]> {
  const url = `${MUTOPIA_TABLE_URL}?startat=${startAt}`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "AlexandriaLibrary/2.0 (personal public-domain archive)",
    },
  });
  if (!res.ok) return [];

  const html = await res.text();
  const $ = cheerio.load(html);
  const scores: MutopiaScore[] = [];

  $("table.result-table").each((_, tableEl) => {
    const rows = $(tableEl).find("tr");
    if (rows.length < 3) return;

    const r0Cells = $(rows[0]).find("td");
    const r1Cells = $(rows[1]).find("td");

    const title = $(r0Cells[0]).text().replace(/\s+/g, " ").trim();
    const rawComposer = $(r0Cells[1])
      .text()
      .replace(/^by\s+/i, "")
      .replace(/\s+/g, " ")
      .trim();
    const opus = $(r0Cells[2]).text().replace(/\s+/g, " ").trim();

    const instrument = $(r1Cells[0])
      .text()
      .replace(/^for\s+/i, "")
      .replace(/\s+/g, " ")
      .trim();
    const style = $(r1Cells[2]).text().replace(/\s+/g, " ").trim() || "Classical";

    // Extract piece ID, PDF link (prefer Letter or A4), and MIDI link
    let mutopiaId = 0;
    let pdfUrl = "";
    let a4PdfUrl = "";
    let midiUrl = "";
    let license = "Public Domain";

    $(tableEl)
      .find("a")
      .each((__, aEl) => {
        const href = ($(aEl).attr("href") ?? "").trim();
        const text = $(aEl).text().trim();

        const idMatch = href.match(/piece-info\.cgi\?id=(\d+)/i);
        if (idMatch?.[1]) {
          mutopiaId = Number.parseInt(idMatch[1], 10);
        }
        if (href.endsWith("-let.pdf")) {
          pdfUrl = href.replace(/^http:\/\//i, "https://");
        } else if (href.endsWith(".pdf") && !a4PdfUrl) {
          a4PdfUrl = href.replace(/^http:\/\//i, "https://");
        } else if (href.endsWith(".mid") && !midiUrl) {
          midiUrl = href.replace(/^http:\/\//i, "https://");
        }
        if (/public domain|creative commons/i.test(text)) {
          license = text;
        }
      });

    const finalPdf = pdfUrl || a4PdfUrl;
    if (!title || !mutopiaId || !finalPdf) return;

    scores.push({
      id: `mutopia:${mutopiaId}`,
      mutopiaId,
      title,
      composer: rawComposer || "Unknown Composer",
      composerLast: extractComposerLastName(rawComposer || title),
      ...(opus ? { opus } : {}),
      style,
      instrument: instrument || "Piano",
      instrumentCategory: categorizeInstrument(instrument || "Piano"),
      pdfUrl: finalPdf,
      ...(midiUrl ? { midiUrl } : {}),
      pieceUrl: `https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=${mutopiaId}`,
      license,
    });
  });

  return scores;
}

async function main() {
  console.log("Syncing Mutopia Project sheet music catalog...");
  const allScores: MutopiaScore[] = [];
  const seenIds = new Set<number>();

  // Mutopia has ~2,120 pieces (10 per page -> ~215 pages). Fetch in polite 6-way batches.
  const maxStart = 2200;
  const batchSize = 6;
  let consecutiveEmpty = 0;

  for (let start = 0; start <= maxStart; start += batchSize * 10) {
    const offsets = Array.from({ length: batchSize }, (_, i) => start + i * 10);
    const batchResults = await Promise.all(
      offsets.map((off) => fetchMutopiaPage(off).catch(() => []))
    );

    let batchFound = 0;
    for (const pageScores of batchResults) {
      for (const score of pageScores) {
        if (seenIds.has(score.mutopiaId)) continue;
        seenIds.add(score.mutopiaId);
        allScores.push(score);
        batchFound++;
      }
    }

    if (batchFound === 0) {
      consecutiveEmpty++;
      if (consecutiveEmpty >= 2) break;
    } else {
      consecutiveEmpty = 0;
    }

    if (allScores.length % 300 < 65) {
      console.log(`Indexed ${allScores.length} Mutopia scores so far...`);
    }

    await new Promise((r) => setTimeout(r, 120));
  }

  const catalog: MutopiaCatalog = {
    updatedAt: new Date().toISOString(),
    count: allScores.length,
    scores: allScores,
  };

  await fs.writeFile(OUTPUT_PATH, JSON.stringify(catalog), "utf8");
  console.log(`Done! Wrote ${allScores.length} Mutopia scores to ${OUTPUT_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
