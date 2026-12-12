export type ArtMediumCategory =
  | "Paintings"
  | "Drawings & Prints"
  | "Photography"
  | "Sculpture";

export const ART_MEDIUM_CATEGORIES: readonly ArtMediumCategory[] = [
  "Paintings",
  "Drawings & Prints",
  "Photography",
  "Sculpture",
] as const;

export const ART_MOVEMENTS = [
  "Renaissance",
  "Dutch Golden Age",
  "Baroque & Rococo",
  "Romanticism",
  "Impressionism",
  "Post-Impressionism",
  "Japanese Woodblocks",
  "Classical & Neoclassical",
  "Early Modern",
  "Early Photography",
] as const;

export const ART_SUBJECTS = [
  "Landscapes",
  "Portraits",
  "Mythology & Allegory",
  "Still Life",
  "Seascapes & Skies",
  "Cityscapes & Architecture",
  "Nature & Botanical",
  "Night & Nocturnes",
] as const;

export type ArtMuseumSource = "cma" | "aic" | "met";

export interface ArtworkItem {
  id: string; // e.g. "cma:94979", "aic:27992", "met:436535"
  source: ArtMuseumSource;
  museum: string;
  title: string;
  artist: string;
  dateDisplay: string;
  mediumCategory: ArtMediumCategory;
  mediumDetail: string;
  dimensions?: string;
  department?: string;
  culture?: string;
  movement?: string;
  subjects: string[];
  thumbUrl: string;
  imageUrl: string; // high-res web/zoom image
  downloadUrl: string; // full-res download / Drive save image
  museumUrl?: string;
  creditLine?: string;
  description?: string;
  isHighlight?: boolean;
}

export interface ArtHighlightsCatalog {
  updatedAt: string;
  count: number;
  artworks: ArtworkItem[];
}

export interface ArtSearchResponse {
  count: number;
  page: number;
  hasNext: boolean;
  artworks: ArtworkItem[];
}
