import { DriveApiError } from "@/lib/drive-state";

const DRIVE_API_BASE = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3";
const EPUB_MIME_TYPE = "application/epub+zip";

interface DriveFileEntry {
  id: string;
  name: string;
}

interface DriveFileListResponse {
  files?: DriveFileEntry[];
}

function escapeDriveQueryLiteral(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export interface DriveUploadResult {
  fileId: string;
  alreadyExisted: boolean;
}

/**
 * Duplicate-safe binary EPUB upload into the user's canonical `/Standard Ebooks` folder.
 * Reuses an existing non-trashed file with the same name if already present.
 */
export async function uploadEpubToDrive(params: {
  accessToken: string;
  folderId: string;
  filename: string;
  buffer: Buffer;
}): Promise<DriveUploadResult> {
  const { accessToken, folderId, filename, buffer } = params;

  const escapedName = escapeDriveQueryLiteral(filename);
  const query = `name = '${escapedName}' and '${folderId}' in parents and trashed = false`;
  const searchParams = new URLSearchParams({
    q: query,
    spaces: "drive",
    orderBy: "createdTime asc",
    pageSize: "1",
    fields: "files(id,name)",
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
  const existing = listData.files?.[0];
  if (existing?.id) {
    return { fileId: existing.id, alreadyExisted: true };
  }

  const boundary = `alexandria_epub_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const metadata = JSON.stringify({
    name: filename,
    parents: [folderId],
    mimeType: EPUB_MIME_TYPE,
  });

  const preamble = Buffer.from(
    [
      `--${boundary}`,
      "Content-Type: application/json; charset=UTF-8",
      "",
      metadata,
      `--${boundary}`,
      `Content-Type: ${EPUB_MIME_TYPE}`,
      "",
      "",
    ].join("\r\n"),
    "utf8"
  );
  const epilogue = Buffer.from(`\r\n--${boundary}--\r\n`, "utf8");
  const multipartBody = Buffer.concat([preamble, buffer, epilogue]);

  const uploadRes = await fetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
        "Content-Length": String(multipartBody.length),
      },
      body: multipartBody,
      cache: "no-store",
    }
  );

  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => "");
    throw new DriveApiError(
      `Google Drive EPUB upload failed (${uploadRes.status}): ${errText.slice(0, 300)}`,
      uploadRes.status
    );
  }

  const uploaded = (await uploadRes.json()) as { id?: string };
  if (!uploaded.id) {
    throw new DriveApiError("Google Drive upload did not return a file ID", 502);
  }

  return { fileId: uploaded.id, alreadyExisted: false };
}
