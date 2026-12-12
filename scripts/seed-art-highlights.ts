import fs from "node:fs/promises";
import path from "node:path";
import type {
  ArtHighlightsCatalog,
  ArtMediumCategory,
  ArtworkItem,
} from "../src/types/art";

const OUTPUT_PATH = path.join(
  process.cwd(),
  "public",
  "data",
  "art-highlights.json"
);

const CMA_API = "https://openaccess-api.clevelandart.org/api/artworks/";
const AIC_API = "https://api.artic.edu/api/v1/artworks";

function classifyMovement(text: string, dateDisplay: string): string | undefined {
  const hay = `${text} ${dateDisplay}`.toLowerCase();
  if (/(ukiyo-e|woodblock|edo period|meiji|hokusai|hiroshige|utamaro)/.test(hay)) {
    return "Japanese Woodblocks";
  }
  if (/(impressionis|monet|renoir|degas|pissarro|sisley|morisot|cassatt)/.test(hay)) {
    return "Impressionism";
  }
  if (/(post-impression|van gogh|gauguin|cézanne|cezanne|seurat|toulouse-lautrec)/.test(hay)) {
    return "Post-Impressionism";
  }
  if (/(renaissance|14\d\d|15\d\d|botticelli|raphael|titian|dürer|durer|leonardo|michelangelo)/.test(hay)) {
    return "Renaissance";
  }
  if (/(dutch|rembrandt|vermeer|hals|ruisdael|steen|16\d\d.*netherland)/.test(hay)) {
    return "Dutch Golden Age";
  }
  if (/(baroque|rococo|caravaggio|rubens|velázquez|velazquez|boucher|fragonard|tiepolo)/.test(hay)) {
    return "Baroque & Rococo";
  }
  if (/(romantic|turner|constable|friedrich|delacroix|goya|bierstadt|cole)/.test(hay)) {
    return "Romanticism";
  }
  if (/(neoclassic|david|ingres|canova|classical|greek|roman)/.test(hay)) {
    return "Classical & Neoclassical";
  }
  if (/(photograph|daguerreotype|albumen|gelatin silver|cyanotype|platinum print)/.test(hay)) {
    return "Early Photography";
  }
  if (/(190\d|191\d|192\d|modern|cubis|fauvis|expressionis|kandinsky|klimt|munch|hopper|o'keeffe)/.test(hay)) {
    return "Early Modern";
  }
  return undefined;
}

function classifySubjects(text: string): string[] {
  const hay = text.toLowerCase();
  const out: string[] = [];
  if (/(landscape|mountain|valley|river|forest|meadow|hill|countryside|garden|field|tree)/.test(hay)) {
    out.push("Landscapes");
  }
  if (/(portrait|self-portrait|madame|monsieur|lady|gentleman|woman|man|girl|boy|saint|queen|king)/.test(hay)) {
    out.push("Portraits");
  }
  if (/(myth|venus|apollo|zeus|athena|angel|allegory|nymph|bacchus|orpheus|saint|madonna|christ)/.test(hay)) {
    out.push("Mythology & Allegory");
  }
  if (/(still life|vase|flower|bouquet|fruit|table|pitcher|apples|roses|sunflowers)/.test(hay)) {
    out.push("Still Life");
  }
  if (/(sea|ocean|harbor|ship|boat|wave|coast|beach|maritime|cloud|sky|storm)/.test(hay)) {
    out.push("Seascapes & Skies");
  }
  if (/(city|street|bridge|cathedral|venice|paris|london|rome|architecture|palace|canal|interior)/.test(hay)) {
    out.push("Cityscapes & Architecture");
  }
  if (/(bird|horse|cat|dog|lion|botanical|iris|water lilies|lily|poppies|nature)/.test(hay)) {
    out.push("Nature & Botanical");
  }
  if (/(night|nocturne|moon|moonlight|twilight|sunset|dusk|evening|starry|candle)/.test(hay)) {
    out.push("Night & Nocturnes");
  }
  return out;
}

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

async function fetchCmaCategory(
  cmaType: string,
  limit: number
): Promise<ArtworkItem[]> {
  const params = new URLSearchParams({
    cc0: "1",
    has_image: "1",
    type: cmaType,
    limit: String(limit),
  });
  const res = await fetch(`${CMA_API}?${params.toString()}`, {
    headers: {
      Accept: "application/json",
      "User-Agent": "AlexandriaLibrary/2.0 (personal public-domain gallery)",
    },
  });
  if (!res.ok) {
    console.warn(`CMA (${cmaType}) HTTP ${res.status}`);
    return [];
  }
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
      images?: {
        web?: { url?: string };
        print?: { url?: string };
      };
    }>;
  };

  const items: ArtworkItem[] = [];
  for (const raw of json.data ?? []) {
    const mediumCategory = mapCmaType(raw.type ?? cmaType);
    const webUrl = raw.images?.web?.url;
    if (!mediumCategory || !webUrl || !raw.title) continue;

    const artist =
      raw.creators?.[0]?.description?.replace(/\s*\([^)]*\)\s*$/g, "").trim() ||
      raw.culture?.[0] ||
      "Unknown Artist";
    const dateDisplay = raw.creation_date?.trim() || "";
    const combinedText = `${raw.title} ${artist} ${raw.technique ?? ""} ${raw.department ?? ""} ${(raw.culture ?? []).join(" ")} ${raw.wall_description ?? ""}`;

    items.push({
      id: `cma:${raw.id}`,
      source: "cma",
      museum: "Cleveland Museum of Art",
      title: raw.title.trim(),
      artist,
      dateDisplay,
      mediumCategory,
      mediumDetail: raw.technique?.trim() || mediumCategory,
      ...(raw.measurements ? { dimensions: raw.measurements.trim() } : {}),
      ...(raw.department ? { department: raw.department.trim() } : {}),
      ...(raw.culture?.[0] ? { culture: raw.culture[0] } : {}),
      movement: classifyMovement(combinedText, dateDisplay),
      subjects: classifySubjects(combinedText),
      thumbUrl: webUrl,
      imageUrl: webUrl,
      downloadUrl: raw.images?.print?.url || webUrl,
      ...(raw.url ? { museumUrl: raw.url } : {}),
      ...(raw.creditline ? { creditLine: raw.creditline.trim() } : {}),
      ...(raw.wall_description
        ? { description: raw.wall_description.trim().slice(0, 500) }
        : {}),
      isHighlight: true,
    });
  }
  return items;
}

async function fetchAicHighlights(pages: number): Promise<ArtworkItem[]> {
  const items: ArtworkItem[] = [];
  const fields =
    "id,title,artist_title,date_display,artwork_type_title,medium_display,dimensions,department_title,place_of_origin,credit_line,image_id,is_public_domain,style_title,subject_titles,classification_title";

  for (let page = 1; page <= pages; page++) {
    const url = `${AIC_API}?page=${page}&limit=100&fields=${fields}`;
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "AlexandriaLibrary/2.0 (personal public-domain gallery)",
      },
    });
    if (!res.ok) {
      console.warn(`AIC page ${page} HTTP ${res.status}`);
      break;
    }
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
        style_title?: string | null;
        subject_titles?: string[];
      }>;
    };

    for (const raw of json.data ?? []) {
      if (!raw.is_public_domain || !raw.image_id || !raw.title) continue;
      const mediumCategory = mapAicType(raw.artwork_type_title ?? "");
      if (!mediumCategory) continue;

      const artist = raw.artist_title?.trim() || "Unknown Artist";
      const dateDisplay = raw.date_display?.trim() || "";
      const combinedText = `${raw.title} ${artist} ${raw.medium_display ?? ""} ${raw.style_title ?? ""} ${(raw.subject_titles ?? []).join(" ")} ${raw.place_of_origin ?? ""}`;

      items.push({
        id: `aic:${raw.id}`,
        source: "aic",
        museum: "Art Institute of Chicago",
        title: raw.title.trim(),
        artist,
        dateDisplay,
        mediumCategory,
        mediumDetail: raw.medium_display?.trim() || mediumCategory,
        ...(raw.dimensions ? { dimensions: raw.dimensions.trim() } : {}),
        ...(raw.department_title
          ? { department: raw.department_title.trim() }
          : {}),
        ...(raw.place_of_origin ? { culture: raw.place_of_origin.trim() } : {}),
        movement: classifyMovement(combinedText, dateDisplay),
        subjects: classifySubjects(combinedText),
        thumbUrl: `https://www.artic.edu/iiif/2/${raw.image_id}/full/600,/0/default.jpg`,
        imageUrl: `https://www.artic.edu/iiif/2/${raw.image_id}/full/1686,/0/default.jpg`,
        downloadUrl: `https://www.artic.edu/iiif/2/${raw.image_id}/full/1686,/0/default.jpg`,
        museumUrl: `https://www.artic.edu/artworks/${raw.id}`,
        ...(raw.credit_line ? { creditLine: raw.credit_line.trim() } : {}),
        isHighlight: true,
      });
    }

    await new Promise((r) => setTimeout(r, 150));
  }

  return items;
}

async function main() {
  console.log("Seeding curated Fine Art Highlights (Paintings, Drawings & Prints, Photography, Sculpture)...");

  const [cmaPaintings, cmaPrints, cmaDrawings, cmaPhotos, cmaSculpture, aicWorks] =
    await Promise.all([
      fetchCmaCategory("Painting", 550),
      fetchCmaCategory("Print", 220),
      fetchCmaCategory("Drawing", 180),
      fetchCmaCategory("Photograph", 180),
      fetchCmaCategory("Sculpture", 180),
      fetchAicHighlights(12),
    ]);

  const combined = [
    ...cmaPaintings,
    ...aicWorks,
    ...cmaPrints,
    ...cmaDrawings,
    ...cmaPhotos,
    ...cmaSculpture,
  ];

  // Deduplicate by id
  const seen = new Set<string>();
  const artworks: ArtworkItem[] = [];
  for (const item of combined) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    artworks.push(item);
  }

  const catalog: ArtHighlightsCatalog = {
    updatedAt: new Date().toISOString(),
    count: artworks.length,
    artworks,
  };

  await fs.writeFile(OUTPUT_PATH, JSON.stringify(catalog), "utf8");
  console.log(
    `Done! Wrote ${artworks.length} CC0 Fine Art works (CMA: ${
      cmaPaintings.length +
      cmaPrints.length +
      cmaDrawings.length +
      cmaPhotos.length +
      cmaSculpture.length
    }, AIC: ${aicWorks.length}) to ${OUTPUT_PATH}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
