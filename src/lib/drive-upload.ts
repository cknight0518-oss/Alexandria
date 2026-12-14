import { createHash } from "node:crypto";
import { DriveApiError } from "@/lib/drive-state";

const DRIVE_API_BASE = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3";
const EPUB_MIME_TYPE = "application/epub+zip";

interface DriveFileEntry {
  id: string;
  name: string;
  appProperties?: Record<string, string>;
}

interface DriveFileListResponse {
  files?: DriveFileEntry[];
}

function hashSourceId(sourceId: string): string {
  return createHash("sha256").update(sourceId).digest("hex");
}

function escapeDriveQueryLiteral(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export interface DriveUploadResult {
  fileId: string;
  alreadyExisted: boolean;
}

/**
 * Duplicate-safe binary file upload to Google Drive using `uploadType=resumable`.
 * Supports files well beyond Google Drive's 5 MB multipart limit (e.g. illustrated EPUBs,
 * high-res Fine Art images, PDFs, and audio files).
 */
export async function uploadFileToDrive(params: {
  accessToken: string;
  folderId: string;
  filename: string;
  mimeType: string;
  buffer: Buffer;
  sourceId: string;
}): Promise<DriveUploadResult> {
  const { accessToken, folderId, filename, mimeType, buffer, sourceId } =
    params;

  const sourceHash = hashSourceId(sourceId);
  const escapedName = escapeDriveQueryLiteral(filename);
  const escapedFolderId = escapeDriveQueryLiteral(folderId);
  const query = `'${escapedFolderId}' in parents and trashed = false and (appProperties has { key='axSrc' and value='${sourceHash}' } or name = '${escapedName}')`;
  const searchParams = new URLSearchParams({
    q: query,
    spaces: "drive",
    orderBy: "createdTime asc",
    pageSize: "10",
    fields: "files(id,name,appProperties)",
  });

  const listRes = await fetch(
    `${DRIVE_API_BASE}/files?${searchParams.toString()}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    }
  );

  if (!listRes.ok) {
    const errText = await listRes.text().catch(() => "");
    throw new DriveApiError(
      `Google Drive lookup failed (${listRes.status}): ${errText.slice(0, 300)}`,
      listRes.status
    );
  }

  const listData = (await listRes.json()) as DriveFileListResponse;
  const files = listData.files ?? [];
  const hashMatch = files.find((f) => f.appProperties?.axSrc === sourceHash);
  if (hashMatch?.id) {
    return { fileId: hashMatch.id, alreadyExisted: true };
  }
  const legacyNameMatch = files.find(
    (f) => f.name === filename && !f.appProperties?.axSrc
  );
  if (legacyNameMatch?.id) {
    return { fileId: legacyNameMatch.id, alreadyExisted: true };
  }

  // Step 1: Initiate resumable upload session
  const metadata = JSON.stringify({
    name: filename,
    parents: [folderId],
    mimeType,
    appProperties: { axSrc: sourceHash },
  });

  const initRes = await fetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=resumable&fields=id`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": mimeType,
        "X-Upload-Content-Length": String(buffer.length),
      },
      body: metadata,
      cache: "no-store",
    }
  );

  if (!initRes.ok) {
    const errText = await initRes.text().catch(() => "");
    throw new DriveApiError(
      `Google Drive resumable upload init failed (${initRes.status}): ${errText.slice(0, 300)}`,
      initRes.status
    );
  }

  const uploadUrl = initRes.headers.get("location");
  if (!uploadUrl) {
    throw new DriveApiError(
      "Google Drive resumable upload did not return a session Location header",
      502
    );
  }

  // Step 2: Upload the binary payload to the resumable session URI
  const uploadRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": mimeType,
      "Content-Length": String(buffer.length),
    },
    body: new Uint8Array(buffer),
    cache: "no-store",
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => "");
    throw new DriveApiError(
      `Google Drive file upload failed (${uploadRes.status}): ${errText.slice(0, 300)}`,
      uploadRes.status
    );
  }

  const uploaded = (await uploadRes.json()) as { id?: string };
  if (!uploaded.id) {
    throw new DriveApiError("Google Drive upload did not return a file ID", 502);
  }

  return { fileId: uploaded.id, alreadyExisted: false };
}

/**
 * Duplicate-safe binary EPUB upload into the user's Drive folder.
 * Wrapper over uploadFileToDrive preserving v1 call signature.
 */
export async function uploadEpubToDrive(params: {
  accessToken: string;
  folderId: string;
  filename: string;
  buffer: Buffer;
  sourceId: string;
}): Promise<DriveUploadResult> {
  return uploadFileToDrive({
    ...params,
    mimeType: EPUB_MIME_TYPE,
  });
}
