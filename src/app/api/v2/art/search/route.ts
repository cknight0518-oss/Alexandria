import { NextResponse, type NextRequest } from "next/server";
import { apiError } from "@/lib/api-error";
import { requireAuthorizedUser } from "@/lib/auth-guard";
import type {
  ArtMediumCategory,
  ArtSearchResponse,
  ArtworkItem,
} from "@/types/art";

export const runtime = "nodejs";

const CMA_API = "https://openaccess-api.clevelandart.org/api/artworks/";
const AIC_SEARCH_API = "https://api.artic.edu/api/v1/artworks/search";
const SOURCE_TIMEOUT_MS = 6_500;

function mapCmaType(type: string): ArtMediumCategory | null {
  const t = type.toLowerCase();
  if (t === "painting") return "Paintings";
  if (t === "drawing" || t === "print") return "Drawings & Prints";
  if (t === "photograph") return "Photography";
  if (t === "sculpture") return "Sculpture";
  return null;
}

function mapAicType(type: string): ArtMediumCategory | null {
  const t = type.toLowerCase();
  if (t === "painting") return "Paintings";
  if (t === "print" || t === "drawing and watercolor") return "Drawings & Prints";
  if (t === "photograph") return "Photography";
  if (t === "sculpture") return "Sculpture";
  return null;
}

function mediumToCmaTypes(medium: string): string[] {
  switch (medium) {
    case "Paintings":
      return ["Painting"];
    case "Drawings & Prints":
      return ["Drawing", "Print"];
    case "Photography":
      return ["Photograph"];
    case "Sculpture":
      return ["Sculpture"];
    default:
      return [];
  }
}

function mediumToAicTypes(medium: string): string[] {
  switch (medium) {
    case "Paintings":
      return ["Painting"];
    case "Drawings & Prints":
      return ["Print", "Drawing and Watercolor"];
    case "Photography":
      return ["Photograph"];
    case "Sculpture":
      return ["Sculpture"];
    default:
      return [
        "Painting",
        "Print",
        "Drawing and Watercolor",
        "Photograph",
        "Sculpture",
      ];
  }
}

interface SourceSearchResult {
  items: ArtworkItem[];
  rawCount: number;
  hasMore: boolean;
}

async function fetchCmaPage(
  q: string,
  cmaType: string | null,
  medium: string,
  limit: number,
  page: number,
  signal: AbortSignal
): Promise<{ items: ArtworkItem[]; rawCount: number }> {
  const params = new URLSearchParams({
    cc0: "1",
    has_image: "1",
    limit: String(limit),
    skip: String((page - 1) * limit),
  });
  if (q) params.set("q", q);
  if (cmaType) params.set("type", cmaType);

  const res = await fetch(`${CMA_API}?${params.toString()}`, {
    headers: {
      Accept: "application/json",
      "User-Agent": "AlexandriaLibrary/2.0 (personal public-domain gallery)",
    },
    next: { revalidate: 3600 },
    signal,
  });
  if (!res.ok) return { items: [], rawCount: 0 };

  const json = (await res.json()) as {
    data?: Array<{
      id: number;
      title?: string;
      creation_date?: string;
      type?: string;
      technique?: string;
      measurements?: string;
      department?: string;
      culture?: string[];
      creditline?: string;
      wall_description?: string;
      url?: string;
      creators?: Array<{ description?: string }>;
      images?: { web?: { url?: string }; print?: { url?: string } };
    }>;
  };

  const rawList = json.data ?? [];
  const items: ArtworkItem[] = [];
  for (const raw of rawList) {
    const cat = mapCmaType(raw.type ?? "");
    const webUrl = raw.images?.web?.url;
    if (!cat || !webUrl || !raw.title) continue;
    if (medium && cat !== medium) continue;

    const artist =
      raw.creators?.[0]?.description?.replace(/\s*\([^)]*\)\s*$/g, "").trim() ||
      raw.culture?.[0] ||
      "Unknown Artist";

    items.push({
      id: `cma:${raw.id}`,
      source: "cma",
      museum: "Cleveland Museum of Art",
      title: raw.title.trim(),
      artist,
      dateDisplay: raw.creation_date?.trim() || "",
      mediumCategory: cat,
      mediumDetail: raw.technique?.trim() || cat,
      ...(raw.measurements ? { dimensions: raw.measurements.trim() } : {}),
      ...(raw.department ? { department: raw.department.trim() } : {}),
      ...(raw.culture?.[0] ? { culture: raw.culture[0] } : {}),
      subjects: [],
      thumbUrl: webUrl,
      imageUrl: webUrl,
      downloadUrl: raw.images?.print?.url || webUrl,
      ...(raw.url ? { museumUrl: raw.url } : {}),
      ...(raw.creditline ? { creditLine: raw.creditline.trim() } : {}),
      ...(raw.wall_description
        ? { description: raw.wall_description.trim().slice(0, 500) }
        : {}),
    });
  }
  return { items, rawCount: rawList.length };
}

async function searchCma(
  q: string,
  medium: string,
  page: number
): Promise<SourceSearchResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SOURCE_TIMEOUT_MS);

  try {
    const cmaTypes = mediumToCmaTypes(medium);
    if (cmaTypes.length <= 1) {
      const limit = 20;
      const single = await fetchCmaPage(
        q,
        cmaTypes[0] ?? null,
        medium,
        limit,
        page,
        controller.signal
      );
      return {
        items: single.items,
        rawCount: single.rawCount,
        hasMore: single.rawCount === limit,
      };
    }

    const perTypeLimit = Math.floor(20 / cmaTypes.length);
    const results = await Promise.all(
      cmaTypes.map((type) =>
        fetchCmaPage(q, type, medium, perTypeLimit, page, controller.signal)
      )
    );

    const merged: ArtworkItem[] = [];
    const maxLen = Math.max(...results.map((r) => r.items.length), 0);
    for (let i = 0; i < maxLen; i++) {
      for (const r of results) {
        if (r.items[i]) merged.push(r.items[i]);
      }
    }

    const rawCount = results.reduce((sum, r) => sum + r.rawCount, 0);
    const hasMore = results.some((r) => r.rawCount === perTypeLimit);
    return { items: merged, rawCount, hasMore };
  } catch {
    return { items: [], rawCount: 0, hasMore: false };
  } finally {
    clearTimeout(timer);
  }
}

async function searchAic(
  q: string,
  medium: string,
  page: number
): Promise<SourceSearchResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SOURCE_TIMEOUT_MS);

  try {
    const limit = 25;
    const fields = [
      "id",
      "title",
      "artist_title",
      "date_display",
      "artwork_type_title",
      "medium_display",
      "dimensions",
      "department_title",
      "place_of_origin",
      "credit_line",
      "image_id",
      "is_public_domain",
    ];
    const aicTypes = mediumToAicTypes(medium);

    const requestBody: Record<string, unknown> = {
      ...(q ? { q } : {}),
      page,
      limit,
      fields,
      query: {
        bool: {
          filter: [
            { term: { is_public_domain: true } },
            { exists: { field: "image_id" } },
            { terms: { "artwork_type_title.keyword": aicTypes } },
          ],
        },
      },
    };

    const res = await fetch(AIC_SEARCH_API, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": "AlexandriaLibrary/2.0 (personal public-domain gallery)",
      },
      body: JSON.stringify(requestBody),
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return { items: [], rawCount: 0, hasMore: false };

    const json = (await res.json()) as {
      data?: Array<{
        id: number;
        title?: string;
        artist_title?: string | null;
        date_display?: string | null;
        artwork_type_title?: string | null;
        medium_display?: string | null;
        dimensions?: string | null;
        department_title?: string | null;
        place_of_origin?: string | null;
        credit_line?: string | null;
        image_id?: string | null;
        is_public_domain?: boolean;
      }>;
    };

    const rawList = json.data ?? [];
    const items: ArtworkItem[] = [];
    for (const raw of rawList) {
      if (!raw.is_public_domain || !raw.image_id || !raw.title) continue;
      const cat = mapAicType(raw.artwork_type_title ?? "");
      if (!cat) continue;
      if (medium && cat !== medium) continue;

      items.push({
        id: `aic:${raw.id}`,
        source: "aic",
        museum: "Art Institute of Chicago",
        title: raw.title.trim(),
        artist: raw.artist_title?.trim() || "Unknown Artist",
        dateDisplay: raw.date_display?.trim() || "",
        mediumCategory: cat,
        mediumDetail: raw.medium_display?.trim() || cat,
        ...(raw.dimensions ? { dimensions: raw.dimensions.trim() } : {}),
        ...(raw.department_title
          ? { department: raw.department_title.trim() }
          : {}),
        ...(raw.place_of_origin ? { culture: raw.place_of_origin.trim() } : {}),
        subjects: [],
        thumbUrl: `https://www.artic.edu/iiif/2/${raw.image_id}/full/600,/0/default.jpg`,
        imageUrl: `https://www.artic.edu/iiif/2/${raw.image_id}/full/1686,/0/default.jpg`,
        downloadUrl: `https://www.artic.edu/iiif/2/${raw.image_id}/full/1686,/0/default.jpg`,
        museumUrl: `https://www.artic.edu/artworks/${raw.id}`,
        ...(raw.credit_line ? { creditLine: raw.credit_line.trim() } : {}),
      });
    }
    return {
      items,
      rawCount: rawList.length,
      hasMore: rawList.length === limit,
    };
  } catch {
    return { items: [], rawCount: 0, hasMore: false };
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
  const medium = (searchParams.get("medium") ?? "").trim();
  const pageRaw = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? pageRaw : 1;

  if (!q && !medium) {
    return apiError(
      400,
      "VALIDATION_ERROR",
      "Provide a search query or medium filter."
    );
  }

  const [cmaResult, aicResult] = await Promise.all([
    searchCma(q, medium, page),
    searchAic(q, medium, page),
  ]);

  // Interleave Cleveland & AIC results for visual variety
  const interleaved: ArtworkItem[] = [];
  const maxLen = Math.max(cmaResult.items.length, aicResult.items.length);
  for (let i = 0; i < maxLen; i++) {
    if (cmaResult.items[i]) interleaved.push(cmaResult.items[i]);
    if (aicResult.items[i]) interleaved.push(aicResult.items[i]);
  }

  const payload: ArtSearchResponse = {
    count: interleaved.length,
    page,
    hasNext: cmaResult.hasMore || aicResult.hasMore,
    artworks: interleaved,
  };

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      "Cache-Control": "private, max-age=300",
    },
  });
}
