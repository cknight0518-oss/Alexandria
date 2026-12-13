import { z } from "zod";

export type DeliveryDestination = "kindle" | "drive";
export type WingFolderKey =
  | "books"
  | "audiobooks"
  | "audio"
  | "sheetMusic"
  | "art";

export const WING_DEFAULT_PATHS: Record<WingFolderKey, string[]> = {
  books: ["Books", "Ebooks"],
  audiobooks: ["Books", "Audiobooks"],
  audio: ["Music", "MP3s"],
  sheetMusic: ["Music", "Sheet Music"],
  art: ["Art"],
};

export interface UserTastes {
  broad: string[];
  genres: string[];
  moods: string[];
}

export interface MusicTastes {
  eras: string[];
  instruments: string[];
  moods: string[];
  completed?: boolean;
}

export interface ArtTastes {
  movements: string[];
  mediums: string[];
  subjects: string[];
  completed?: boolean;
}

export interface SentBookRecord {
  sentAt: string;
  destinations: DeliveryDestination[];
  driveFileId?: string;
}

export interface SavedMediaSnapshot {
  id: string;
  title: string;
  creator: string;
  thumbUrl?: string;
  sourceUrl?: string;
  savedAt: string;
}

export interface ExhibitRecord {
  name: string;
  items: SavedMediaSnapshot[];
  createdAt: string;
}

export interface WingFolderRef {
  id: string;
  name: string;
  isCustom?: boolean;
}

export type WingDriveFolders = Partial<Record<WingFolderKey, WingFolderRef>>;

export interface LibraryState {
  schemaVersion: 2;
  rev: number;
  kindleEmail: string;
  senderWhitelisted: boolean;
  driveFolderId?: string;
  driveFolderName?: string;
  tastes: UserTastes;
  musicTastes?: MusicTastes;
  artTastes?: ArtTastes;
  tbr: string[];
  sent: Record<string, SentBookRecord>;
  savedAudio: SavedMediaSnapshot[];
  savedScores: SavedMediaSnapshot[];
  savedArt: SavedMediaSnapshot[];
  exhibits: Record<string, ExhibitRecord>;
  wingFolders?: WingDriveFolders;
}

export const DEFAULT_LIBRARY_STATE: LibraryState = {
  schemaVersion: 2,
  rev: 0,
  kindleEmail: "",
  senderWhitelisted: false,
  tastes: {
    broad: [],
    genres: [],
    moods: [],
  },
  tbr: [],
  sent: {},
  savedAudio: [],
  savedScores: [],
  savedArt: [],
  exhibits: {},
};

const DRIVE_FOLDER_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

const SafeHttpUrlSchema = z
  .string()
  .url()
  .max(1000)
  .refine(isSafeHttpUrl, { message: "URL must use http or https" });

const OptionalDriveFolderIdSchema = z
  .string()
  .trim()
  .max(200)
  .refine((v) => v === "" || DRIVE_FOLDER_ID_REGEX.test(v), {
    message: "Invalid Google Drive folder ID",
  });

const SavedMediaSnapshotSchema = z.object({
  id: z.string().min(1).max(200),
  title: z.string().min(1).max(300),
  creator: z.string().min(1).max(200),
  thumbUrl: SafeHttpUrlSchema.optional(),
  sourceUrl: SafeHttpUrlSchema.optional(),
  savedAt: z.string().min(1).max(64).optional(),
});

export const PatchStateSchema = z.object({
  kindleEmail: z
    .string()
    .trim()
    .refine(
      (v) =>
        v === "" ||
        (z.string().email().safeParse(v).success &&
          v.toLowerCase().endsWith("@kindle.com")),
      {
        message: "Must be a valid @kindle.com address or empty",
      }
    )
    .optional(),
  senderWhitelisted: z.boolean().optional(),
  driveFolderId: OptionalDriveFolderIdSchema.optional(),
  driveFolderName: z.string().trim().max(255).optional(),
  tastes: z
    .object({
      broad: z.array(z.string().min(1).max(100)).max(10),
      genres: z.array(z.string().min(1).max(100)).max(20),
      moods: z.array(z.string().min(1).max(100)).max(20),
    })
    .optional(),
  musicTastes: z
    .object({
      eras: z.array(z.string().min(1).max(100)).max(15),
      instruments: z.array(z.string().min(1).max(100)).max(15),
      moods: z.array(z.string().min(1).max(100)).max(15),
      completed: z.boolean().optional(),
    })
    .optional(),
  artTastes: z
    .object({
      movements: z.array(z.string().min(1).max(100)).max(15),
      mediums: z.array(z.string().min(1).max(100)).max(10),
      subjects: z.array(z.string().min(1).max(100)).max(15),
      completed: z.boolean().optional(),
    })
    .optional(),
  tbrAction: z
    .object({
      slug: z.string().min(1).max(200),
      action: z.enum(["add", "remove"]),
    })
    .optional(),
  savedMediaAction: z
    .object({
      collection: z.enum(["audio", "scores", "art"]),
      action: z.enum(["add", "remove"]),
      id: z.string().min(1).max(200),
      snapshot: SavedMediaSnapshotSchema.optional(),
    })
    .optional(),
  exhibitAction: z
    .object({
      exhibitId: z.string().min(1).max(100),
      name: z.string().min(1).max(120).optional(),
      action: z.enum(["create", "delete", "add_item", "remove_item"]),
      itemId: z.string().min(1).max(200).optional(),
      snapshot: SavedMediaSnapshotSchema.optional(),
    })
    .optional(),
  wingFolderAction: z
    .object({
      wing: z.enum(["books", "audiobooks", "audio", "sheetMusic", "art"]),
      folderId: OptionalDriveFolderIdSchema,
      folderName: z.string().trim().max(255),
    })
    .optional(),
});

export type PatchStateInput = z.infer<typeof PatchStateSchema>;

export interface StateGetResponse {
  state: LibraryState;
  senderAddress: string;
}

export interface StatePatchResponse {
  state: LibraryState;
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function normalizeSnapshots(raw: unknown): SavedMediaSnapshot[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: SavedMediaSnapshot[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === "string" ? obj.id.trim() : "";
    const title = typeof obj.title === "string" ? obj.title.trim() : "";
    const creator = typeof obj.creator === "string" ? obj.creator.trim() : "";
    if (!id || !title || seen.has(id)) continue;
    seen.add(id);

    const snapshot: SavedMediaSnapshot = {
      id,
      title,
      creator: creator || "Unknown",
      savedAt:
        typeof obj.savedAt === "string" && obj.savedAt
          ? obj.savedAt
          : new Date().toISOString(),
    };
    if (typeof obj.thumbUrl === "string") {
      const trimmedThumb = obj.thumbUrl.trim();
      if (trimmedThumb && isSafeHttpUrl(trimmedThumb)) {
        snapshot.thumbUrl = trimmedThumb;
      }
    }
    if (typeof obj.sourceUrl === "string") {
      const trimmedSource = obj.sourceUrl.trim();
      if (trimmedSource && isSafeHttpUrl(trimmedSource)) {
        snapshot.sourceUrl = trimmedSource;
      }
    }
    out.push(snapshot);
  }
  return out;
}

function normalizeWingFolders(raw: unknown): WingDriveFolders | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const keys: WingFolderKey[] = [
    "books",
    "audiobooks",
    "audio",
    "sheetMusic",
    "art",
  ];
  const result: WingDriveFolders = {};
  let hasAny = false;

  for (const key of keys) {
    const val = obj[key];
    if (!val || typeof val !== "object" || Array.isArray(val)) continue;
    const ref = val as Record<string, unknown>;
    const id = typeof ref.id === "string" ? ref.id.trim() : "";
    const name = typeof ref.name === "string" ? ref.name.trim() : "";
    if (!id || !name) continue;
    result[key] = {
      id,
      name,
      ...(typeof ref.isCustom === "boolean" ? { isCustom: ref.isCustom } : {}),
    };
    hasAny = true;
  }

  return hasAny ? result : undefined;
}

export function normalizeLibraryState(raw: unknown): LibraryState {
  if (!raw || typeof raw !== "object") {
    return structuredClone(DEFAULT_LIBRARY_STATE);
  }

  const obj = raw as Record<string, unknown>;
  const rawTastes =
    obj.tastes && typeof obj.tastes === "object"
      ? (obj.tastes as Record<string, unknown>)
      : {};

  const sent: Record<string, SentBookRecord> = {};
  if (obj.sent && typeof obj.sent === "object" && !Array.isArray(obj.sent)) {
    for (const [slug, record] of Object.entries(
      obj.sent as Record<string, unknown>
    )) {
      if (!record || typeof record !== "object") continue;
      const rec = record as Record<string, unknown>;
      const sentAt = typeof rec.sentAt === "string" ? rec.sentAt : "";
      const destinations = Array.isArray(rec.destinations)
        ? rec.destinations.filter(
            (d): d is DeliveryDestination => d === "kindle" || d === "drive"
          )
        : [];
      const driveFileId =
        typeof rec.driveFileId === "string" ? rec.driveFileId : undefined;
      sent[slug] = driveFileId
        ? { sentAt, destinations, driveFileId }
        : { sentAt, destinations };
    }
  }

  const exhibits: Record<string, ExhibitRecord> = {};
  if (
    obj.exhibits &&
    typeof obj.exhibits === "object" &&
    !Array.isArray(obj.exhibits)
  ) {
    for (const [exhibitId, rawExhibit] of Object.entries(
      obj.exhibits as Record<string, unknown>
    )) {
      if (!rawExhibit || typeof rawExhibit !== "object") continue;
      const ex = rawExhibit as Record<string, unknown>;
      const name = typeof ex.name === "string" ? ex.name.trim() : "";
      if (!name) continue;
      exhibits[exhibitId] = {
        name,
        items: normalizeSnapshots(ex.items),
        createdAt:
          typeof ex.createdAt === "string" && ex.createdAt
            ? ex.createdAt
            : new Date().toISOString(),
      };
    }
  }

  const driveFolderId =
    typeof obj.driveFolderId === "string" && obj.driveFolderId.trim()
      ? obj.driveFolderId.trim()
      : undefined;
  const driveFolderName =
    typeof obj.driveFolderName === "string" && obj.driveFolderName.trim()
      ? obj.driveFolderName.trim()
      : undefined;

  let musicTastes: MusicTastes | undefined;
  if (obj.musicTastes && typeof obj.musicTastes === "object") {
    const mt = obj.musicTastes as Record<string, unknown>;
    musicTastes = {
      eras: Array.from(new Set(toStringArray(mt.eras))),
      instruments: Array.from(new Set(toStringArray(mt.instruments))),
      moods: Array.from(new Set(toStringArray(mt.moods))),
      ...(typeof mt.completed === "boolean" ? { completed: mt.completed } : {}),
    };
  }

  let artTastes: ArtTastes | undefined;
  if (obj.artTastes && typeof obj.artTastes === "object") {
    const at = obj.artTastes as Record<string, unknown>;
    artTastes = {
      movements: Array.from(new Set(toStringArray(at.movements))),
      mediums: Array.from(new Set(toStringArray(at.mediums))),
      subjects: Array.from(new Set(toStringArray(at.subjects))),
      ...(typeof at.completed === "boolean" ? { completed: at.completed } : {}),
    };
  }

  const wingFolders = normalizeWingFolders(obj.wingFolders);
  const rev =
    typeof obj.rev === "number" && Number.isInteger(obj.rev) && obj.rev >= 0
      ? obj.rev
      : 0;

  return {
    schemaVersion: 2,
    rev,
    kindleEmail: typeof obj.kindleEmail === "string" ? obj.kindleEmail : "",
    senderWhitelisted:
      typeof obj.senderWhitelisted === "boolean"
        ? obj.senderWhitelisted
        : false,
    ...(driveFolderId ? { driveFolderId } : {}),
    ...(driveFolderName ? { driveFolderName } : {}),
    tastes: {
      broad: toStringArray(rawTastes.broad),
      genres: toStringArray(rawTastes.genres),
      moods: toStringArray(rawTastes.moods),
    },
    ...(musicTastes ? { musicTastes } : {}),
    ...(artTastes ? { artTastes } : {}),
    tbr: Array.from(new Set(toStringArray(obj.tbr))),
    sent,
    savedAudio: normalizeSnapshots(obj.savedAudio),
    savedScores: normalizeSnapshots(obj.savedScores),
    savedArt: normalizeSnapshots(obj.savedArt),
    exhibits,
    ...(wingFolders ? { wingFolders } : {}),
  };
}
