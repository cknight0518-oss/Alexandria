import { z } from "zod";

export type DeliveryDestination = "kindle" | "drive";

export interface UserTastes {
  broad: string[];
  genres: string[];
  moods: string[];
}

export interface SentBookRecord {
  sentAt: string;
  destinations: DeliveryDestination[];
  driveFileId?: string;
}

export interface LibraryState {
  kindleEmail: string;
  senderWhitelisted: boolean;
  tastes: UserTastes;
  tbr: string[];
  sent: Record<string, SentBookRecord>;
}

export const DEFAULT_LIBRARY_STATE: LibraryState = {
  kindleEmail: "",
  senderWhitelisted: false,
  tastes: {
    broad: [],
    genres: [],
    moods: [],
  },
  tbr: [],
  sent: {},
};

export const PatchStateSchema = z.object({
  kindleEmail: z
    .string()
    .trim()
    .email("Must be a valid email address")
    .refine((v) => v.toLowerCase().endsWith("@kindle.com"), {
      message: "Must be a valid @kindle.com address",
    })
    .optional(),
  senderWhitelisted: z.boolean().optional(),
  tastes: z
    .object({
      broad: z.array(z.string().min(1).max(100)).max(10),
      genres: z.array(z.string().min(1).max(100)).max(20),
      moods: z.array(z.string().min(1).max(100)).max(20),
    })
    .optional(),
  tbrAction: z
    .object({
      slug: z.string().min(1).max(200),
      action: z.enum(["add", "remove"]),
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

  return {
    kindleEmail: typeof obj.kindleEmail === "string" ? obj.kindleEmail : "",
    senderWhitelisted:
      typeof obj.senderWhitelisted === "boolean"
        ? obj.senderWhitelisted
        : false,
    tastes: {
      broad: toStringArray(rawTastes.broad),
      genres: toStringArray(rawTastes.genres),
      moods: toStringArray(rawTastes.moods),
    },
    tbr: Array.from(new Set(toStringArray(obj.tbr))),
    sent,
  };
}
