import { z } from "zod";
import type { DeliveryDestination, LibraryState } from "@/types/state";

const ALLOWED_EPUB_PREFIXES = [
  "https://standardebooks.org/ebooks/",
  "https://www.gutenberg.org/",
  "https://gutenberg.pglaf.org/",
  "https://www.mutopiaproject.org/ftp/",
];

function isAllowedEpubUrl(url: string): boolean {
  return ALLOWED_EPUB_PREFIXES.some((prefix) => url.startsWith(prefix));
}

export const DeliverBookSchema = z.object({
  slug: z.string().min(1).max(200),
  title: z.string().min(1).max(300),
  author: z.string().min(1).max(200),
  epubUrl: z
    .string()
    .url()
    .refine(isAllowedEpubUrl, {
      message:
        "epubUrl must point to standardebooks.org or gutenberg.org",
    }),
  fallbackEpubUrl: z
    .string()
    .url()
    .refine(isAllowedEpubUrl, {
      message: "fallbackEpubUrl must point to an allowed public-domain source",
    })
    .optional(),
});

export const DeliverSchema = z
  .object({
    books: z.array(DeliverBookSchema).min(1).max(10),
    sendToKindle: z.boolean().default(true),
    saveToDrive: z.boolean().default(false),
  })
  .refine((data) => data.sendToKindle || data.saveToDrive, {
    message: "Select at least one delivery destination (Kindle or Google Drive).",
  });

export type DeliverBookInput = z.infer<typeof DeliverBookSchema>;
export type DeliverInput = z.infer<typeof DeliverSchema>;

export interface DeliveredBookResult {
  slug: string;
  filename: string;
  sizeBytes: number;
  destinations: DeliveryDestination[];
  driveFileId?: string;
}

export interface DeliverResponse {
  delivered: DeliveredBookResult[];
  state: LibraryState;
}
