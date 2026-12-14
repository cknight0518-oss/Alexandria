import { NextResponse, type NextRequest } from "next/server";
import { apiError, zodErrorToDetails } from "@/lib/api-error";
import { requireAuthorizedUser } from "@/lib/auth-guard";
import {
  DriveApiError,
  mutateLibraryState,
  readLibraryState,
  resolveWingDriveFolder,
} from "@/lib/drive-state";
import { uploadEpubToDrive } from "@/lib/drive-upload";
import {
  EpubFetchError,
  fetchVerifiedDocument,
  type FetchedEpub,
} from "@/lib/epub-fetch";
import { MailDeliveryError, sendEpubsToKindle } from "@/lib/mailer";
import {
  DeliverSchema,
  type DeliveredBookResult,
  type DeliverResponse,
} from "@/types/deliver";
import type { DeliveryDestination, LibraryState } from "@/types/state";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_RAW_ATTACHMENT_BYTES = 18 * 1024 * 1024; // ~25 MB Gmail cap after base64 overhead
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_SENT = 15;

function countRecentKindleDeliveries(state: LibraryState, nowMs: number): number {
  let count = 0;
  for (const record of Object.values(state.sent)) {
    if (!record.destinations.includes("kindle")) continue;
    const sentMs = Date.parse(record.sentAt);
    if (Number.isFinite(sentMs) && nowMs - sentMs <= RATE_LIMIT_WINDOW_MS) {
      count++;
    }
  }
  return count;
}

function applyDeliveryToState(
  current: LibraryState,
  params: {
    fetched: FetchedEpub[];
    destinationsBySlug: Map<string, DeliveryDestination[]>;
    driveFileIds: Map<string, string>;
    sentAt: string;
    cacheBooksSubfolder: { id: string; name: string } | null;
  }
): LibraryState {
  const next = structuredClone(current);
  if (params.cacheBooksSubfolder && !next.wingFolders?.books) {
    next.wingFolders = {
      ...(next.wingFolders ?? {}),
      books: {
        id: params.cacheBooksSubfolder.id,
        name: params.cacheBooksSubfolder.name,
        isCustom: false,
      },
    };
  }
  for (const item of params.fetched) {
    const slug = item.book.slug;
    const destinations = params.destinationsBySlug.get(slug) ?? [];
    const driveFileId = params.driveFileIds.get(slug);
    next.sent[slug] = {
      sentAt: params.sentAt,
      destinations,
      ...(driveFileId ? { driveFileId } : {}),
    };
  }
  return next;
}

export async function POST(request: NextRequest) {
  const auth = await requireAuthorizedUser(request);
  if (!auth.ok) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "VALIDATION_ERROR", "Request body must be valid JSON.");
  }

  const parsed = DeliverSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      400,
      "VALIDATION_ERROR",
      "Invalid delivery request payload.",
      zodErrorToDetails(parsed.error)
    );
  }

  const { books, sendToKindle, saveToDrive } = parsed.data;
  const { accessToken, email: userEmail } = auth.user;

  // 1. Load User State & Persistent Rate Limit
  let initialState: LibraryState;
  let folderId: string;
  try {
    const handle = await readLibraryState(accessToken, { userEmail });
    initialState = handle.state;
    folderId = handle.folderId;
  } catch (err) {
    if (err instanceof DriveApiError && err.status === 401) {
      return apiError(
        401,
        "UNAUTHORIZED",
        "Your Google Drive authorization expired. Please sign in again."
      );
    }
    console.error("[api/v1/deliver] Failed to load Drive state:", err);
    return apiError(
      502,
      "DRIVE_SYNC_FAILED",
      "Failed to load your library state from Google Drive."
    );
  }

  // Validate Kindle settings and rate limit before any Drive folder side effects
  if (sendToKindle) {
    if (
      !initialState.kindleEmail ||
      !initialState.kindleEmail.toLowerCase().endsWith("@kindle.com")
    ) {
      return apiError(
        400,
        "KINDLE_EMAIL_MISSING",
        "Please configure a valid @kindle.com address in Settings before sending books to Kindle."
      );
    }

    const recentCount = countRecentKindleDeliveries(initialState, Date.now());
    if (recentCount >= RATE_LIMIT_MAX_SENT) {
      return apiError(
        429,
        "RATE_LIMITED",
        "Delivery rate limit reached (15 Kindle deliveries per 10 minutes). Please wait a few minutes before sending more."
      );
    }
  }

  // Resolve target Books folder (custom wingFolders.books -> v1 driveFolderId -> auto /Books subfolder)
  let targetDriveFolderId = initialState.driveFolderId || folderId;
  let targetDriveFolderLabel = initialState.driveFolderName || "Standard Ebooks";
  let cacheBooksSubfolder: { id: string; name: string } | null = null;

  if (saveToDrive) {
    try {
      const resolved = await resolveWingDriveFolder({
        accessToken,
        state: initialState,
        rootFolderId: folderId,
        wing: "books",
      });
      targetDriveFolderId = resolved.folderId;
      targetDriveFolderLabel = resolved.folderName;
      if (resolved.shouldCache) {
        cacheBooksSubfolder = { id: resolved.folderId, name: resolved.folderName };
      }
    } catch (err) {
      console.error("[api/v1/deliver] Failed to resolve Books Drive folder:", err);
      return apiError(
        502,
        "DRIVE_SYNC_FAILED",
        "Failed to resolve your Google Drive Books folder."
      );
    }
  }

  // 2. Fetch & Verify EPUB Binary for each book
  const fetched: FetchedEpub[] = [];
  for (const book of books) {
    try {
      const epub = await fetchVerifiedDocument(book);
      fetched.push(epub);
    } catch (err) {
      const message =
        err instanceof EpubFetchError
          ? err.message
          : `Failed to fetch EPUB for "${book.title}".`;
      return apiError(502, "EPUB_FETCH_FAILED", message);
    }
  }

  // 3. 18 MB Raw Attachment Guard (only applies when emailing to Kindle)
  // If a Gutenberg illustrated EPUB pushes us over 18 MB, automatically retry its lighter no-images edition.
  if (sendToKindle) {
    let totalBytes = fetched.reduce((sum, item) => sum + item.buffer.length, 0);
    if (totalBytes > MAX_RAW_ATTACHMENT_BYTES) {
      for (let i = 0; i < fetched.length; i++) {
        const item = fetched[i];
        if (item.book.slug.startsWith("gutenberg:") || item.book.fallbackEpubUrl) {
          try {
            const lighter = await fetchVerifiedDocument(item.book, {
              preferNoImages: true,
            });
            if (lighter.buffer.length < item.buffer.length) {
              fetched[i] = lighter;
            }
          } catch {
            // Keep original buffer if lighter variant unavailable
          }
        }
      }
      totalBytes = fetched.reduce((sum, item) => sum + item.buffer.length, 0);
    }

    if (totalBytes > MAX_RAW_ATTACHMENT_BYTES) {
      let fallbackSaved = false;
      let fallbackState: LibraryState | undefined;

      if (saveToDrive) {
        try {
          const sentAt = new Date().toISOString();
          const uploadedIds = new Map<string, string>();
          for (const item of fetched) {
            const upload = await uploadEpubToDrive({
              accessToken,
              folderId: targetDriveFolderId,
              filename: item.filename,
              buffer: item.buffer,
              sourceId: item.book.slug,
            });
            uploadedIds.set(item.book.slug, upload.fileId);
          }
          fallbackSaved = true;

          const destinationsBySlug = new Map<string, DeliveryDestination[]>(
            fetched.map((item) => [item.book.slug, ["drive"]])
          );
          const updated = await mutateLibraryState(
            accessToken,
            (current) =>
              applyDeliveryToState(current, {
                fetched,
                destinationsBySlug,
                driveFileIds: uploadedIds,
                sentAt,
                cacheBooksSubfolder,
              }),
            { maxAttempts: 5, userEmail }
          );
          fallbackState = updated.state;
        } catch (err) {
          console.error(
            "[api/v1/deliver] Drive upload failed during oversized fallback:",
            err
          );
        }
      }

      const totalMb = (totalBytes / (1024 * 1024)).toFixed(1);
      const message = saveToDrive
        ? fallbackSaved
          ? `Combined EPUB size (${totalMb} MB) exceeds Gmail's 18 MB raw attachment limit. Saved to your Google Drive /${targetDriveFolderLabel} folder instead.`
          : `Combined EPUB size (${totalMb} MB) exceeds Gmail's 18 MB raw attachment limit, and saving to your Google Drive /${targetDriveFolderLabel} folder also failed.`
        : `Combined EPUB size (${totalMb} MB) exceeds Gmail's 18 MB raw attachment limit. Try sending fewer books at once or saving to Google Drive.`;

      return apiError(
        413,
        "ATTACHMENT_TOO_LARGE",
        message,
        undefined,
        fallbackState ? { state: fallbackState } : undefined
      );
    }

    // 4. Send to Kindle via Nodemailer
    try {
      await sendEpubsToKindle({
        to: initialState.kindleEmail,
        attachments: fetched.map((item) => ({
          filename: item.filename,
          buffer: item.buffer,
          title: item.book.title,
        })),
      });
    } catch (err) {
      const message =
        err instanceof MailDeliveryError
          ? err.message
          : "Failed to deliver EPUB(s) to Kindle.";
      console.error("[api/v1/deliver] SMTP delivery error:", err);
      return apiError(502, "MAIL_DELIVERY_FAILED", message);
    }
  }

  // 5. Upload to Google Drive (if requested)
  const driveFileIds = new Map<string, string>();
  if (saveToDrive) {
    try {
      for (const item of fetched) {
        const upload = await uploadEpubToDrive({
          accessToken,
          folderId: targetDriveFolderId,
          filename: item.filename,
          buffer: item.buffer,
          sourceId: item.book.slug,
        });
        driveFileIds.set(item.book.slug, upload.fileId);
      }
    } catch (err) {
      if (sendToKindle) {
        console.error("[api/v1/deliver] Drive EPUB upload error after Kindle send:", err);
        const partialSentAt = new Date().toISOString();
        const destinationsBySlug = new Map<string, DeliveryDestination[]>();
        for (const item of fetched) {
          const uploaded = driveFileIds.has(item.book.slug);
          destinationsBySlug.set(
            item.book.slug,
            uploaded ? ["kindle", "drive"] : ["kindle"]
          );
        }
        try {
          const updated = await mutateLibraryState(
            accessToken,
            (current) =>
              applyDeliveryToState(current, {
                fetched,
                destinationsBySlug,
                driveFileIds,
                sentAt: partialSentAt,
                cacheBooksSubfolder,
              }),
            { maxAttempts: 5, userEmail }
          );
          return apiError(
            502,
            "DRIVE_SYNC_FAILED",
            "Book(s) were emailed to Kindle, but uploading to Google Drive failed.",
            undefined,
            { state: updated.state }
          );
        } catch (stateErr) {
          console.error(
            "[api/v1/deliver] Failed to persist Kindle send after Drive upload error:",
            stateErr
          );
          return apiError(
            502,
            "DRIVE_SYNC_FAILED",
            "Delivery succeeded, but updating library-state.json on Google Drive failed."
          );
        }
      }
      if (err instanceof DriveApiError && err.status === 401) {
        return apiError(
          401,
          "UNAUTHORIZED",
          "Your Google Drive authorization expired while uploading EPUBs. Please sign in again."
        );
      }
      console.error("[api/v1/deliver] Drive EPUB upload error:", err);
      return apiError(
        502,
        "DRIVE_SYNC_FAILED",
        "Failed to upload EPUB(s) to your Google Drive folder."
      );
    }
  }

  // 6. Persist State via conflict-safe read-mutate-write
  const sentAt = new Date().toISOString();
  const destinations: DeliveryDestination[] = [
    ...(sendToKindle ? (["kindle"] as const) : []),
    ...(saveToDrive ? (["drive"] as const) : []),
  ];
  const destinationsBySlug = new Map<string, DeliveryDestination[]>(
    fetched.map((item) => [item.book.slug, destinations])
  );

  let updatedState: LibraryState;
  try {
    const updated = await mutateLibraryState(
      accessToken,
      (current) =>
        applyDeliveryToState(current, {
          fetched,
          destinationsBySlug,
          driveFileIds,
          sentAt,
          cacheBooksSubfolder,
        }),
      { maxAttempts: 5 }
    );
    updatedState = updated.state;
  } catch (err) {
    console.error("[api/v1/deliver] Failed to persist sent state:", err);
    return apiError(
      502,
      "DRIVE_SYNC_FAILED",
      "Delivery succeeded, but updating library-state.json on Google Drive failed."
    );
  }

  const delivered: DeliveredBookResult[] = fetched.map((item) => {
    const driveFileId = driveFileIds.get(item.book.slug);
    return {
      slug: item.book.slug,
      filename: item.filename,
      sizeBytes: item.buffer.length,
      destinations,
      ...(driveFileId ? { driveFileId } : {}),
    };
  });

  const payload: DeliverResponse = {
    delivered,
    state: updatedState,
  };

  return NextResponse.json(payload, { status: 200 });
}
