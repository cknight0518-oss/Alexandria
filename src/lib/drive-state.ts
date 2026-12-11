import {
  DEFAULT_LIBRARY_STATE,
  normalizeLibraryState,
  type LibraryState,
} from "@/types/state";

const DRIVE_API_BASE = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3";

export const LIBRARY_FOLDER_NAME = "Standard Ebooks";
export const STATE_FILE_NAME = "library-state.json";
const FOLDER_MIME_TYPE = "application/vnd.google-apps.folder";

export class DriveApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "DriveApiError";
    this.status = status;
  }
}

interface DriveFileEntry {
  id: string;
  name: string;
  createdTime?: string;
}

interface DriveFileListResponse {
  files?: DriveFileEntry[];
}

export interface LibraryStateHandle {
  state: LibraryState;
  fileId: string;
  folderId: string;
}

async function driveFetch(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${accessToken}`);

  const response = await fetch(url, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => "");
    throw new DriveApiError(
      `Google Drive API error (${response.status}): ${bodyText.slice(0, 300)}`,
      response.status
    );
  }

  return response;
}

/**
 * Finds the oldest non-trashed `/Standard Ebooks` folder (orderBy=createdTime asc)
 * or creates it if none exists.
 */
export async function findOrCreateLibraryFolder(
  accessToken: string
): Promise<string> {
  const query = `name = '${LIBRARY_FOLDER_NAME}' and mimeType = '${FOLDER_MIME_TYPE}' and trashed = false`;
  const params = new URLSearchParams({
    q: query,
    spaces: "drive",
    orderBy: "createdTime asc",
    pageSize: "1",
    fields: "files(id,name,createdTime)",
  });

  const listResponse = await driveFetch(
    `${DRIVE_API_BASE}/files?${params.toString()}`,
    accessToken
  );
  const listData = (await listResponse.json()) as DriveFileListResponse;
  const existing = listData.files?.[0];

  if (existing?.id) {
    return existing.id;
  }

  const createResponse = await driveFetch(
    `${DRIVE_API_BASE}/files?fields=id`,
    accessToken,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify({
        name: LIBRARY_FOLDER_NAME,
        mimeType: FOLDER_MIME_TYPE,
      }),
    }
  );

  const created = (await createResponse.json()) as { id?: string };
  if (!created.id) {
    throw new DriveApiError("Google Drive did not return a folder ID", 502);
  }

  return created.id;
}

/**
 * Finds the oldest non-trashed `library-state.json` inside the canonical folder
 * (orderBy=createdTime asc) or creates a default state file if none exists.
 */
export async function findOrCreateStateFile(
  accessToken: string,
  folderId: string
): Promise<{ fileId: string; created: boolean }> {
  const query = `name = '${STATE_FILE_NAME}' and '${folderId}' in parents and trashed = false`;
  const params = new URLSearchParams({
    q: query,
    spaces: "drive",
    orderBy: "createdTime asc",
    pageSize: "1",
    fields: "files(id,name,createdTime)",
  });

  const listResponse = await driveFetch(
    `${DRIVE_API_BASE}/files?${params.toString()}`,
    accessToken
  );
  const listData = (await listResponse.json()) as DriveFileListResponse;
  const existing = listData.files?.[0];

  if (existing?.id) {
    return { fileId: existing.id, created: false };
  }

  const boundary = `alexandria_state_${Date.now()}`;
  const metadata = JSON.stringify({
    name: STATE_FILE_NAME,
    parents: [folderId],
    mimeType: "application/json",
  });
  const content = JSON.stringify(DEFAULT_LIBRARY_STATE, null, 2);

  const multipartBody = [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    metadata,
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    content,
    `--${boundary}--`,
  ].join("\r\n");

  const createResponse = await driveFetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id`,
    accessToken,
    {
      method: "POST",
      headers: {
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  const created = (await createResponse.json()) as { id?: string };
  if (!created.id) {
    throw new DriveApiError("Google Drive did not return a state file ID", 502);
  }

  return { fileId: created.id, created: true };
}

export async function readLibraryState(
  accessToken: string
): Promise<LibraryStateHandle> {
  const folderId = await findOrCreateLibraryFolder(accessToken);
  const { fileId, created } = await findOrCreateStateFile(accessToken, folderId);

  if (created) {
    return {
      state: structuredClone(DEFAULT_LIBRARY_STATE),
      fileId,
      folderId,
    };
  }

  const mediaResponse = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`,
    accessToken
  );
  const rawText = await mediaResponse.text();

  if (!rawText.trim()) {
    return {
      state: structuredClone(DEFAULT_LIBRARY_STATE),
      fileId,
      folderId,
    };
  }

  try {
    const parsed: unknown = JSON.parse(rawText);
    return {
      state: normalizeLibraryState(parsed),
      fileId,
      folderId,
    };
  } catch {
    return {
      state: structuredClone(DEFAULT_LIBRARY_STATE),
      fileId,
      folderId,
    };
  }
}

export async function writeLibraryStateFile(
  accessToken: string,
  fileId: string,
  state: LibraryState
): Promise<void> {
  await driveFetch(
    `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(fileId)}?uploadType=media`,
    accessToken,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify(state, null, 2),
    }
  );
}

/**
 * Conflict-safe read-mutate-write against the user's `library-state.json` on Drive.
 */
export async function mutateLibraryState(
  accessToken: string,
  mutator: (current: LibraryState) => LibraryState
): Promise<LibraryStateHandle> {
  const { state: currentState, fileId, folderId } =
    await readLibraryState(accessToken);
  const nextState = normalizeLibraryState(mutator(structuredClone(currentState)));
  await writeLibraryStateFile(accessToken, fileId, nextState);
  return { state: nextState, fileId, folderId };
}
