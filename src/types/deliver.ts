import { z } from "zod";
import type { DeliveryDestination, LibraryState } from "@/types/state";

export const DeliverBookSchema = z.object({
  slug: z.string().min(1).max(200),
  title: z.string().min(1).max(300),
  author: z.string().min(1).max(200),
  epubUrl: z
    .string()
    .url()
    .startsWith(
      "https://standardebooks.org/ebooks/",
      "epubUrl must point to https://standardebooks.org/ebooks/"
    ),
});

export const DeliverSchema = z.object({
  books: z.array(DeliverBookSchema).min(1).max(10),
  saveToDrive: z.boolean().default(false),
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
