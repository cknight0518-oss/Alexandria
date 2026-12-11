export const CATALOG_MOODS = [
  "Swashbuckling",
  "Dark & Atmospheric",
  "Sleuth & Suspense",
  "Whimsical & Cozy",
  "Sharp & Satirical",
  "Romantic & Heartfelt",
  "Mind-Bending",
  "Mythic & Enchanted",
  "Epic History",
  "Wanderlust & Discovery",
  "Lyrical & Poetic",
  "Philosophical & Reflective",
] as const;

export type CatalogMood = (typeof CATALOG_MOODS)[number];

export interface CatalogBook {
  slug: string;
  title: string;
  author: string;
  description: string;
  subjects: string[];
  moods: CatalogMood[];
  wordCount: number;
  estimatedPages: number;
  readingTimeMinutes: number;
  coverUrl: string;
  epubUrl: string;
  publishedAt: string;
}

export interface CatalogData {
  updatedAt: string;
  count: number;
  books: CatalogBook[];
}
