export interface GutenbergBook {
  slug: string; // e.g. "gutenberg:1342"
  gutenbergId: number;
  title: string;
  author: string;
  subjects: string[];
  bookshelves: string[];
  languages: string[];
  downloadCount: number;
  epubUrl: string;
  epubNoImagesUrl?: string;
}

export interface GutenbergSearchResponse {
  count: number;
  page: number;
  hasNext: boolean;
  hasPrev: boolean;
  books: GutenbergBook[];
}

export interface LibriVoxChapter {
  id: string;
  sectionNumber: string;
  title: string;
  listenUrl: string;
  playtimeSeconds: number;
}

export interface LibriVoxAudiobook {
  id: string;
  slug: string; // e.g. "librivox:1234"
  title: string;
  author: string;
  description: string;
  totalTime: string;
  totalTimeSecs: number;
  language: string;
  zipUrl: string;
  librivoxUrl: string;
  previewStreamUrl?: string;
  chapters: LibriVoxChapter[];
}

export interface LibriVoxSearchResponse {
  count: number;
  audiobooks: LibriVoxAudiobook[];
}

export interface LibriVoxMatchEntry {
  librivoxId: string;
  title: string;
  totalTime: string;
  zipUrl: string;
  librivoxUrl: string;
  previewStreamUrl?: string;
}

export type LibriVoxMatchMap = Record<string, LibriVoxMatchEntry>;
