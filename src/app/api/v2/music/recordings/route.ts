import { NextResponse, type NextRequest } from "next/server";
import { apiError } from "@/lib/api-error";
import { requireAuthorizedUser } from "@/lib/auth-guard";
import type {
  MusicRecording,
  MusicRecordingsResponse,
} from "@/types/music";

export const runtime = "nodejs";

const IA_SEARCH_URL = "https://archive.org/advancedsearch.php";
const IA_METADATA_BASE = "https://archive.org/metadata";
const SEARCH_TIMEOUT_MS = 8_000;
const META_TIMEOUT_MS = 4_500;

interface IaDoc {
  identifier: string;
  title?: string | string[];
  creator?: string | string[];
  collection?: string | string[];
  date?: string;
}

interface IaFileEntry {
  name?: string;
  format?: string;
  length?: string;
}

function firstString(val?: string | string[]): string {
  if (!val) return "";
  return Array.isArray(val) ? String(val[0] ?? "") : String(val);
}

function sanitizeIaQuery(raw: string): string {
  return raw.replace(/["()\\:^~*?!\[\]{}]/g, " ").replace(/\s+/g, " ").trim();
}

async function resolveBestMp3(
  identifier: string
): Promise<{ filename: string; duration?: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), META_TIMEOUT_MS);

  try {
    const res = await fetch(
      `${IA_METADATA_BASE}/${encodeURIComponent(identifier)}/files`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "AlexandriaLibrary/2.0 (personal public-domain archive)",
        },
        next: { revalidate: 86400 },
        signal: controller.signal,
      }
    );
    if (!res.ok) return null;

    const json = (await res.json()) as { result?: IaFileEntry[] };
    const files = json.result ?? [];
    const mp3s = files.filter(
      (f) => typeof f.name === "string" && f.name.toLowerCase().endsWith(".mp3")
    );
    if (mp3s.length === 0) return null;

    // Prefer VBR MP3 (higher quality than 64kbps derivative) and non-sample tracks
    const preferred =
      mp3s.find(
        (f) =>
          (f.format ?? "").toLowerCase().includes("vbr mp3") &&
          !f.name!.toLowerCase().includes("sample")
      ) ??
      mp3s.find((f) => !f.name!.toLowerCase().includes("_64kb")) ??
      mp3s[0];

    return {
      filename: preferred.name!,
      ...(preferred.length ? { duration: preferred.length } : {}),
    };
  } catch {
    return null;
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
  const q = sanitizeIaQuery(searchParams.get("q") ?? "");
  const era = sanitizeIaQuery(searchParams.get("era") ?? "");
  const limitRaw = Number.parseInt(searchParams.get("limit") ?? "16", 10);
  const limit = Math.min(20, Math.max(4, Number.isFinite(limitRaw) ? limitRaw : 16));

  // Strictly verified public-domain / CC0 collections:
  // Musopen (CC0/PD classical recordings) + verified pre-1926 78rpm recordings
  const pdGuard =
    "(collection:musopen OR (collection:78rpm AND date:[1890 TO 1925])) AND mediatype:audio";

  const terms: string[] = [pdGuard];
  if (q) {
    terms.push(`(title:(${q}) OR creator:(${q}) OR subject:(${q}))`);
  }
  if (era) {
    if (era.toLowerCase().includes("jazz") || era.toLowerCase().includes("ragtime")) {
      terms.push("(collection:78rpm AND (jazz OR ragtime OR blues))");
    } else {
      terms.push(`(${era})`);
    }
  }

  const params = new URLSearchParams({
    q: terms.join(" AND "),
    rows: String(limit),
    page: "1",
    output: "json",
  });
  params.append("fl[]", "identifier");
  params.append("fl[]", "title");
  params.append("fl[]", "creator");
  params.append("fl[]", "collection");
  params.append("fl[]", "date");
  params.append("sort[]", "downloads desc");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);

  try {
    const res = await fetch(`${IA_SEARCH_URL}?${params.toString()}`, {
      headers: {
        Accept: "application/json",
        "User-Agent": "AlexandriaLibrary/2.0 (personal public-domain archive)",
      },
      next: { revalidate: 3600 },
      signal: controller.signal,
    });

    if (!res.ok) {
      return apiError(
        502,
        "UPSTREAM_FETCH_FAILED",
        `Public-domain audio archive returned HTTP ${res.status}.`
      );
    }

    const data = (await res.json()) as {
      response?: { docs?: IaDoc[] };
    };
    const docs = data.response?.docs ?? [];

    // Resolve playable MP3 stream URLs in parallel
    const resolved = await Promise.all(
      docs.map(async (doc): Promise<MusicRecording | null> => {
        const mp3 = await resolveBestMp3(doc.identifier);
        if (!mp3) return null;

        const encodedFile = mp3.filename
          .split("/")
          .map((seg) => encodeURIComponent(seg))
          .join("/");
        const streamUrl = `https://archive.org/download/${encodeURIComponent(
          doc.identifier
        )}/${encodedFile}`;

        const rawColl = Array.isArray(doc.collection)
          ? doc.collection
          : doc.collection
            ? [doc.collection]
            : [];
        const isMusopen = rawColl.some((c) =>
          c.toLowerCase().includes("musopen")
        );

        return {
          id: `ia:${doc.identifier}`,
          identifier: doc.identifier,
          title: firstString(doc.title) || doc.identifier,
          composer: firstString(doc.creator) || "Public Domain Performer",
          collection: isMusopen ? "Musopen Classical" : "Pre-1926 78rpm Archive",
          ...(doc.date ? { year: String(doc.date).slice(0, 4) } : {}),
          streamUrl,
          downloadUrl: streamUrl,
          archiveUrl: `https://archive.org/details/${encodeURIComponent(
            doc.identifier
          )}`,
          ...(mp3.duration ? { duration: mp3.duration } : {}),
        };
      })
    );

    const recordings = resolved.filter(
      (r): r is MusicRecording => r !== null
    );

    const payload: MusicRecordingsResponse = {
      count: recordings.length,
      recordings,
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
        ? "Public-domain audio archive timed out. Please try again."
        : "Failed to reach public-domain audio archive."
    );
  } finally {
    clearTimeout(timer);
  }
}
