import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiError, zodErrorToDetails } from "@/lib/api-error";
import { requireAuthorizedUser } from "@/lib/auth-guard";
import {
  DriveApiError,
  mutateLibraryState,
  readLibraryState,
  resolveWingDriveFolder,
} from "@/lib/drive-state";
import { uploadFileToDrive } from "@/lib/drive-upload";
import { ResponseTooLargeError, readBodyWithLimit } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_SAVE_BYTES = 50 * 1024 * 1024;

const ALLOWED_MEDIA_HOSTS = [
  "openaccess-cdn.clevelandart.org",
  "www.artic.edu",
  "images.metmuseum.org",
  "www.mutopiaproject.org",
  "mutopiaproject.org",
  "archive.org",
];

function isAllowedMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      ALLOWED_MEDIA_HOSTS.includes(host) || host.endsWith(".archive.org")
    );
  } catch {
    return false;
  }
}

const SaveToDriveSchema = z.object({
  url: z
    .string()
    .url()
    .refine(isAllowedMediaUrl, {
      message: "Media URL must point to an allowlisted public-domain host.",
    }),
  filename: z.string().trim().min(1).max(200),
  sourceId: z.string().trim().min(1).max(200),
  wing: z.enum(["books", "audiobooks", "audio", "sheetMusic", "art"]),
  subPath: z.string().trim().min(1).max(100).optional(),
  mimeType: z.string().trim().min(3).max(100).optional(),
});

function matchesFileSignature(buffer: Buffer, mimeType: string): boolean {
  const mime = mimeType.toLowerCase();

  if (mime === "image/jpeg" || mime === "image/jpg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }

  if (mime === "image/png") {
    return (
      buffer.length >= 4 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }

  if (mime === "image/webp") {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }

  if (mime === "application/pdf") {
    return (
      buffer.length >= 5 &&
      buffer.subarray(0, 5).toString("ascii") === "%PDF-"
    );
  }

  if (mime === "audio/mpeg" || mime === "audio/mp3") {
    if (
      buffer.length >= 3 &&
      buffer[0] === 0x49 &&
      buffer[1] === 0x44 &&
      buffer[2] === 0x33
    ) {
      return true;
    }
    const scanLimit = Math.min(buffer.length - 1, 4096);
    for (let i = 0; i < scanLimit; i++) {
      if (buffer[i] === 0xff && (buffer[i + 1] & 0xe0) === 0xe0) {
        return true;
      }
    }
    return false;
  }

  return true;
}

function sanitizeFilename(name: string): string {
  return (
    name
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 180) || "Alexandria-File"
  );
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

  const parsed = SaveToDriveSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      400,
      "VALIDATION_ERROR",
      "Invalid Drive save payload.",
      zodErrorToDetails(parsed.error)
    );
  }

  const {
    url,
    filename,
    sourceId,
    wing,
    subPath,
    mimeType: requestedMime,
  } = parsed.data;
  const { accessToken, email: userEmail } = auth.user;

  // 1. Fetch remote public-domain media
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  let buffer: Buffer;
  let contentType: string;

  try {
    const upstream = await fetch(url, {
      headers: {
        "User-Agent":
          "AlexandriaLibrary/2.0 (personal public-domain archive)",
      },
      redirect: "follow",
      cache: "no-store",
      signal: controller.signal,
    });

    if (!upstream.ok) {
      return apiError(
        422,
        "UPSTREAM_FETCH_FAILED",
        `Upstream host returned HTTP ${upstream.status}. You can download this file directly in your browser instead.`
      );
    }

    const upstreamMime =
      upstream.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ??
      "";

    if (
      upstreamMime === "text/html" ||
      upstreamMime === "application/xhtml+xml"
    ) {
      return apiError(
        422,
        "UPSTREAM_FETCH_FAILED",
        "The museum host blocked automated server download. Use Direct Download to save it straight to your device."
      );
    }

    contentType =
      !upstreamMime || upstreamMime === "application/octet-stream"
        ? requestedMime || "application/octet-stream"
        : upstreamMime;

    buffer = await readBodyWithLimit(upstream, MAX_SAVE_BYTES);
    if (buffer.length < 256) {
      return apiError(
        422,
        "UPSTREAM_FETCH_FAILED",
        "Downloaded file was unexpectedly empty."
      );
    }

    if (!matchesFileSignature(buffer, contentType)) {
      return apiError(
        422,
        "UPSTREAM_FETCH_FAILED",
        "Downloaded file contents did not match the expected media format. Use Direct Download instead."
      );
    }
  } catch (err) {
    if (err instanceof ResponseTooLargeError) {
      return apiError(
        413,
        "ATTACHMENT_TOO_LARGE",
        "File exceeds the 50 MB Google Drive save limit. Use Direct Download instead."
      );
    }
    return apiError(
      502,
      "UPSTREAM_FETCH_FAILED",
      "Could not fetch file from upstream archive. Try Direct Download instead."
    );
  } finally {
    clearTimeout(timer);
  }

  // 2. Resolve target wing folder in Google Drive
  let targetFolderId: string;
  let targetFolderName: string;
  let shouldCacheFolder = false;

  try {
    const handle = await readLibraryState(accessToken, { userEmail });
    const resolved = await resolveWingDriveFolder({
      accessToken,
      state: handle.state,
      rootFolderId: handle.folderId,
      wing,
      ...(subPath ? { subPath } : {}),
    });
    targetFolderId = resolved.folderId;
    targetFolderName = resolved.folderName;
    shouldCacheFolder = resolved.shouldCache;
  } catch (err) {
    if (err instanceof DriveApiError && err.status === 401) {
      return apiError(
        401,
        "UNAUTHORIZED",
        "Your Google Drive authorization expired. Please sign in again."
      );
    }
    return apiError(
      502,
      "DRIVE_SYNC_FAILED",
      "Failed to resolve your Google Drive folder."
    );
  }

  // 3. Upload using resumable upload (no 5 MB multipart cap!)
  try {
    const safeName = sanitizeFilename(filename);
    const uploaded = await uploadFileToDrive({
      accessToken,
      folderId: targetFolderId,
      filename: safeName,
      mimeType: contentType,
      buffer,
      sourceId,
    });

    if (shouldCacheFolder) {
      await mutateLibraryState(
        accessToken,
        (current) => {
          const next = structuredClone(current);
          next.wingFolders = {
            ...(next.wingFolders ?? {}),
            [wing]: {
              id: targetFolderId,
              name: targetFolderName,
              isCustom: false,
            },
          };
          return next;
        },
        { userEmail }
      ).catch(() => {});
    }

    return NextResponse.json(
      {
        fileId: uploaded.fileId,
        alreadyExisted: uploaded.alreadyExisted,
        folderName: targetFolderName,
        sizeBytes: buffer.length,
      },
      { status: 200 }
    );
  } catch (err) {
    if (err instanceof DriveApiError && err.status === 401) {
      return apiError(
        401,
        "UNAUTHORIZED",
        "Your Google Drive authorization expired while uploading."
      );
    }
    return apiError(
      502,
      "DRIVE_SYNC_FAILED",
      "Failed to upload file to Google Drive."
    );
  }
}
