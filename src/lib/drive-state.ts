import {
  DRIVE_API_BASE,
  DRIVE_UPLOAD_BASE,
  DriveApiError,
  driveFetch,
  driveFindFirst,
  escapeDriveQueryLiteral,
} from "@/lib/drive-client";
import {
  DEFAULT_LIBRARY_STATE,
  WING_DEFAULT_PATHS,
  normalizeLibraryState,
  type LibraryState,
  type WingFolderKey,
} from "@/types/state";

export { DriveApiError };

export const LIBRARY_FOLDER_NAME = "Standard Ebooks";
export const ALEXANDRIA_ROOT_FOLDER_NAME = "Alexandria";
export const STATE_FILE_NAME = "library-state.json";
const FOLDER_MIME_TYPE = "application/vnd.google-apps.folder";

interface DriveFileEntry {
  id: string;
  name: string;
  createdTime?: string;
  modifiedTime?: string;
}

export interface LibraryStateHandle {
  state: LibraryState;
  fileId: string;
  folderId: string;
  modifiedTime?: string;
}

/**
 * Finds the oldest non-trashed `/Standard Ebooks` folder (orderBy=createdTime asc)
 * or creates it if none exists.
 */
export async function findOrCreateLibraryFolder(
  accessToken: string
): Promise<string> {
  const query = `name = '${LIBRARY_FOLDER_NAME}' and mimeType = '${FOLDER_MIME_TYPE}' and trashed = false`;
  const existing = await driveFindFirst<DriveFileEntry>(accessToken, query);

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
 * Finds or creates a named subfolder inside a parent Drive folder,
 * selecting the oldest matching non-trashed folder to avoid duplicates.
 */
export async function findOrCreateSubfolder(
  accessToken: string,
  parentFolderId: string,
  subfolderName: string
): Promise<{ id: string; name: string }> {
  const escapedName = escapeDriveQueryLiteral(subfolderName);
  const escapedParentId = escapeDriveQueryLiteral(parentFolderId);
  const query = `name = '${escapedName}' and '${escapedParentId}' in parents and mimeType = '${FOLDER_MIME_TYPE}' and trashed = false`;
  const existing = await driveFindFirst<DriveFileEntry>(accessToken, query);

  if (existing?.id) {
    return { id: existing.id, name: existing.name || subfolderName };
  }

  const createResponse = await driveFetch(
    `${DRIVE_API_BASE}/files?fields=id,name`,
    accessToken,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify({
        name: subfolderName,
        parents: [parentFolderId],
        mimeType: FOLDER_MIME_TYPE,
      }),
    }
  );

  const created = (await createResponse.json()) as { id?: string; name?: string };
  if (!created.id) {
    throw new DriveApiError(
      `Google Drive did not return a subfolder ID for "${subfolderName}"`,
      502
    );
  }

  return { id: created.id, name: created.name || subfolderName };
}

interface StateFileCacheEntry {
  fileId: string;
  folderId: string;
  cachedAt: number;
}

const STATE_FILE_CACHE_TTL_MS = 10 * 60 * 1000;
const stateFileCache = new Map<string, StateFileCacheEntry>();

function normalizeCacheKey(email?: string): string | null {
  const trimmed = email?.trim().toLowerCase();
  return trimmed ? trimmed : null;
}

export function clearStateFileCache(): void {
  stateFileCache.clear();
}

/**
 * Finds the top-level `/Alexandria` media root folder in My Drive without creating it.
 */
export async function findAlexandriaRoot(
  accessToken: string
): Promise<{ id: string; name: string } | null> {
  const query = `name = '${ALEXANDRIA_ROOT_FOLDER_NAME}' and 'root' in parents and mimeType = '${FOLDER_MIME_TYPE}' and trashed = false`;
  const existing = await driveFindFirst<DriveFileEntry>(accessToken, query);
  if (existing?.id) {
    return {
      id: existing.id,
      name: existing.name || ALEXANDRIA_ROOT_FOLDER_NAME,
    };
  }
  return null;
}

/**
 * Creates the top-level `/Alexandria` media root folder in My Drive.
 */
export async function createAlexandriaRoot(
  accessToken: string
): Promise<{ id: string; name: string }> {
  const createResponse = await driveFetch(
    `${DRIVE_API_BASE}/files?fields=id,name`,
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=UTF-8" },
      body: JSON.stringify({
        name: ALEXANDRIA_ROOT_FOLDER_NAME,
        parents: ["root"],
        mimeType: FOLDER_MIME_TYPE,
      }),
    }
  );
  const created = (await createResponse.json()) as {
    id?: string;
    name?: string;
  };
  if (!created.id) {
    throw new DriveApiError(
      "Google Drive did not return an Alexandria root folder ID",
      502
    );
  }
  return {
    id: created.id,
    name: created.name || ALEXANDRIA_ROOT_FOLDER_NAME,
  };
}

/**
 * Finds or creates the top-level `/Alexandria` media root folder in My Drive.
 */
export async function findOrCreateAlexandriaRoot(
  accessToken: string
): Promise<{ id: string; name: string }> {
  const existing = await findAlexandriaRoot(accessToken);
  if (existing) {
    return existing;
  }
  return createAlexandriaRoot(accessToken);
}

/**
 * Resolves the target Google Drive folder for a given wing & optional subPath
 * (e.g. Art medium subfolders: Paintings, Drawings & Prints, Photography, Sculpture):
 *
 * Default auto-organized hierarchy:
 * - /Alexandria/Books/Ebooks
 * - /Alexandria/Books/Audiobooks
 * - /Alexandria/Music/MP3s
 * - /Alexandria/Music/Sheet Music
 * - /Alexandria/Art/<Medium>
 *
 * Users can override the root folder (`driveFolderId`) or any individual wing (`wingFolders[wing]`).
 */
export async function resolveWingDriveFolder(params: {
  accessToken: string;
  state: LibraryState;
  rootFolderId?: string;
  wing: WingFolderKey;
  subPath?: string;
}): Promise<{ folderId: string; folderName: string; shouldCache: boolean }> {
  const { accessToken, state, wing, subPath } = params;
  const customRef = state.wingFolders?.[wing];

  let baseFolderId: string;
  let baseFolderLabel: string;
  let shouldCache = false;

  if (customRef?.id && customRef.isCustom) {
    baseFolderId = customRef.id;
    baseFolderLabel = customRef.name;
  } else {
    // Root is either user-chosen root (`driveFolderId`) or auto-created `/Alexandria`
    let currentId: string;
    let currentPathParts: string[];

    if (state.driveFolderId) {
      currentId = state.driveFolderId;
      currentPathParts = [state.driveFolderName || ALEXANDRIA_ROOT_FOLDER_NAME];
    } else {
      const root = await findOrCreateAlexandriaRoot(accessToken);
      currentId = root.id;
      currentPathParts = [root.name];
    }

    const segments = WING_DEFAULT_PATHS[wing];
    for (const seg of segments) {
      const next = await findOrCreateSubfolder(accessToken, currentId, seg);
      currentId = next.id;
      currentPathParts.push(next.name);
    }

    baseFolderId = currentId;
    baseFolderLabel = currentPathParts.join("/");
    shouldCache = !customRef?.id;
  }

  // Optional nested leaf folder (e.g. Art medium: Paintings / Photography / Sculpture)
  if (subPath && subPath.trim()) {
    const leaf = await findOrCreateSubfolder(
      accessToken,
      baseFolderId,
      subPath.trim()
    );
    return {
      folderId: leaf.id,
      folderName: `${baseFolderLabel}/${leaf.name}`,
      shouldCache: false,
    };
  }

  return {
    folderId: baseFolderId,
    folderName: baseFolderLabel,
    shouldCache,
  };
}

/**
 * Finds the oldest non-trashed `library-state.json` inside the canonical folder
 * (orderBy=createdTime asc) or creates a default state file if none exists.
 */
export async function findOrCreateStateFile(
  accessToken: string,
  folderId: string
): Promise<{ fileId: string; created: boolean; modifiedTime?: string }> {
  const escapedFolderId = escapeDriveQueryLiteral(folderId);
  const query = `name = '${STATE_FILE_NAME}' and '${escapedFolderId}' in parents and trashed = false`;
  const existing = await driveFindFirst<DriveFileEntry>(
    accessToken,
    query,
    "files(id,name,createdTime,modifiedTime)"
  );

  if (existing?.id) {
    return {
      fileId: existing.id,
      created: false,
      modifiedTime: existing.modifiedTime,
    };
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
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,modifiedTime`,
    accessToken,
    {
      method: "POST",
      headers: {
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  const created = (await createResponse.json()) as {
    id?: string;
    modifiedTime?: string;
  };
  if (!created.id) {
    throw new DriveApiError("Google Drive did not return a state file ID", 502);
  }

  return {
    fileId: created.id,
    created: true,
    modifiedTime: created.modifiedTime,
  };
}

async function getStateFileModifiedTime(
  accessToken: string,
  fileId: string
): Promise<string | undefined> {
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?fields=modifiedTime`,
    accessToken
  );
  const data = (await res.json()) as { modifiedTime?: string };
  return data.modifiedTime;
}

async function findExistingFolderByName(
  accessToken: string,
  folderName: string
): Promise<string | null> {
  const escaped = escapeDriveQueryLiteral(folderName);
  const query = `name = '${escaped}' and mimeType = '${FOLDER_MIME_TYPE}' and trashed = false`;
  const existing = await driveFindFirst<DriveFileEntry>(accessToken, query);
  return existing?.id ?? null;
}

async function findExistingStateFileInFolder(
  accessToken: string,
  folderId: string
): Promise<{ fileId: string; modifiedTime?: string } | null> {
  const escapedFolderId = escapeDriveQueryLiteral(folderId);
  const query = `name = '${STATE_FILE_NAME}' and '${escapedFolderId}' in parents and trashed = false`;
  const existing = await driveFindFirst<DriveFileEntry>(
    accessToken,
    query,
    "files(id,name,createdTime,modifiedTime)"
  );
  if (!existing?.id) return null;
  return { fileId: existing.id, modifiedTime: existing.modifiedTime };
}

function parseStateText(
  rawText: string,
  fileId: string,
  folderId: string,
  modifiedTime?: string
): LibraryStateHandle {
  if (!rawText.trim()) {
    return {
      state: structuredClone(DEFAULT_LIBRARY_STATE),
      fileId,
      folderId,
      modifiedTime,
    };
  }

  try {
    const parsed: unknown = JSON.parse(rawText);
    return {
      state: normalizeLibraryState(parsed),
      fileId,
      folderId,
      modifiedTime,
    };
  } catch {
    // Never silently overwrite a corrupt/partial read with DEFAULT_LIBRARY_STATE
    throw new DriveApiError(
      "library-state.json on Google Drive could not be parsed as valid JSON.",
      502
    );
  }
}

export async function readLibraryState(
  accessToken: string,
  options?: { userEmail?: string }
): Promise<LibraryStateHandle> {
  const cacheKey = normalizeCacheKey(options?.userEmail);
  if (cacheKey) {
    const cached = stateFileCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < STATE_FILE_CACHE_TTL_MS) {
      try {
        const [metaRes, mediaRes] = await Promise.all([
          driveFetch(
            `${DRIVE_API_BASE}/files/${encodeURIComponent(cached.fileId)}?fields=modifiedTime,trashed`,
            accessToken
          ),
          driveFetch(
            `${DRIVE_API_BASE}/files/${encodeURIComponent(cached.fileId)}?alt=media`,
            accessToken
          ),
        ]);
        const meta = (await metaRes.json()) as {
          modifiedTime?: string;
          trashed?: boolean;
        };
        if (meta.trashed === true) {
          stateFileCache.delete(cacheKey);
        } else {
          const rawText = await mediaRes.text();
          return parseStateText(
            rawText,
            cached.fileId,
            cached.folderId,
            meta.modifiedTime
          );
        }
      } catch (err) {
        if (err instanceof DriveApiError && err.status === 404) {
          stateFileCache.delete(cacheKey);
        } else {
          throw err;
        }
      }
    } else if (cached) {
      stateFileCache.delete(cacheKey);
    }
  }

  // 1. Check `/Alexandria/library-state.json` without creating `/Alexandria` yet
  const alexandriaRoot = await findAlexandriaRoot(accessToken);
  const inAlexandria = alexandriaRoot
    ? await findExistingStateFileInFolder(accessToken, alexandriaRoot.id)
    : null;

  let folderId: string;
  let fileId: string;
  let modifiedTime: string | undefined;

  if (alexandriaRoot && inAlexandria) {
    folderId = alexandriaRoot.id;
    fileId = inAlexandria.fileId;
    modifiedTime = inAlexandria.modifiedTime;
  } else {
    // 2. Fallback to legacy `/Standard Ebooks/library-state.json` for v1 users
    const legacyFolderId = await findExistingFolderByName(
      accessToken,
      LIBRARY_FOLDER_NAME
    );
    const inLegacy = legacyFolderId
      ? await findExistingStateFileInFolder(accessToken, legacyFolderId)
      : null;

    if (legacyFolderId && inLegacy) {
      folderId = legacyFolderId;
      fileId = inLegacy.fileId;
      modifiedTime = inLegacy.modifiedTime;
    } else {
      // 3. Brand-new user: create `/Alexandria` (if missing) and `library-state.json`
      const root = alexandriaRoot ?? (await createAlexandriaRoot(accessToken));
      folderId = root.id;
      const created = await findOrCreateStateFile(accessToken, root.id);
      if (cacheKey) {
        stateFileCache.set(cacheKey, {
          fileId: created.fileId,
          folderId: root.id,
          cachedAt: Date.now(),
        });
      }
      if (created.created) {
        return {
          state: structuredClone(DEFAULT_LIBRARY_STATE),
          fileId: created.fileId,
          folderId: root.id,
          modifiedTime: created.modifiedTime,
        };
      }
      fileId = created.fileId;
      modifiedTime = created.modifiedTime;
    }
  }

  if (cacheKey) {
    stateFileCache.set(cacheKey, {
      fileId,
      folderId,
      cachedAt: Date.now(),
    });
  }

  const mediaResponse = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`,
    accessToken
  );
  const rawText = await mediaResponse.text();
  return parseStateText(rawText, fileId, folderId, modifiedTime);
}

export async function writeLibraryStateFile(
  accessToken: string,
  fileId: string,
  state: LibraryState
): Promise<string | undefined> {
  const res = await driveFetch(
    `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(fileId)}?uploadType=media&fields=modifiedTime`,
    accessToken,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify(state, null, 2),
    }
  );
  const data = (await res.json().catch(() => ({}))) as { modifiedTime?: string };
  return data.modifiedTime;
}

/**
 * Optimistic read-mutate-write against the user's `library-state.json` on Drive.
 * Re-checks `modifiedTime` right before committing and retries on mismatch up to
 * `maxAttempts`. Because Drive has no conditional PATCH, this reduces the race
 * window between concurrent writers but does not eliminate it completely.
 */
export async function mutateLibraryState(
  accessToken: string,
  mutator: (current: LibraryState) => LibraryState,
  options?: { maxAttempts?: number; userEmail?: string }
): Promise<LibraryStateHandle> {
  const maxAttempts = Math.max(1, options?.maxAttempts ?? 3);

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const handle = await readLibraryState(accessToken, {
      userEmail: options?.userEmail,
    });
    const mutated = normalizeLibraryState(
      mutator(structuredClone(handle.state))
    );
    mutated.rev = handle.state.rev + 1;

    if (handle.modifiedTime) {
      const latestModified = await getStateFileModifiedTime(
        accessToken,
        handle.fileId
      );
      if (latestModified && latestModified !== handle.modifiedTime) {
        continue;
      }
    }

    const newModifiedTime = await writeLibraryStateFile(
      accessToken,
      handle.fileId,
      mutated
    );
    return {
      state: mutated,
      fileId: handle.fileId,
      folderId: handle.folderId,
      modifiedTime: newModifiedTime,
    };
  }

  throw new DriveApiError(
    "Concurrent modification detected while updating library-state.json.",
    409
  );
}
