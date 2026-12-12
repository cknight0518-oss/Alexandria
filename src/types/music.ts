export const MUSIC_ERAS = [
  "Baroque",
  "Classical",
  "Romantic",
  "Impressionist",
  "Early Jazz & Ragtime",
  "Folk & Traditional",
  "Renaissance",
] as const;

export const MUSIC_INSTRUMENTS = [
  "Piano",
  "Orchestral",
  "Strings & Chamber",
  "Guitar & Lute",
  "Organ & Harpsichord",
  "Vocal & Choral",
  "Woodwinds & Brass",
] as const;

export const MUSIC_MOODS = [
  "Nocturnal & Reflective",
  "Triumphant & Dramatic",
  "Light & Playful",
  "Melancholic & Expressive",
  "Contemplative & Sacred",
  "Lively & Dance",
] as const;

export interface MutopiaScore {
  id: string; // e.g. "mutopia:1234"
  mutopiaId: number;
  title: string;
  composer: string;
  composerLast: string;
  opus?: string;
  style: string;
  instrument: string;
  instrumentCategory: string;
  pdfUrl: string;
  midiUrl?: string;
  pieceUrl: string;
  license?: string;
}

export interface MutopiaCatalog {
  updatedAt: string;
  count: number;
  scores: MutopiaScore[];
}

export interface MusicRecording {
  id: string; // e.g. "ia:musopen-chopin-nocturne"
  identifier: string;
  title: string;
  composer: string;
  performer?: string;
  era?: string;
  collection: string;
  year?: string;
  streamUrl: string;
  downloadUrl: string;
  archiveUrl: string;
  duration?: string;
  matchedScoreId?: string;
}

export interface MusicRecordingsResponse {
  count: number;
  recordings: MusicRecording[];
}
