import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiError, zodErrorToDetails } from "@/lib/api-error";
import { requireAuthorizedUser } from "@/lib/auth-guard";
import {
  DRIVE_API_BASE,
  DriveApiError,
  driveFetch,
  escapeDriveQueryLiteral,
} from "@/lib/drive-client";

export const runtime = "nodejs";

const FOLDER_MIME_TYPE = "application/vnd.google-apps.folder";

interface DriveFolderItem {
  id: string;
  name: string;
}

interface DriveFolderListResponse {
  files?: DriveFolderItem[];
}

const CreateFolderSchema = z.object({
  name: z.string().trim().min(1, "Folder name is required").max(120),
  parentId: z.string().trim().min(1).max(200).optional(),
});

/**
 * GET /api/v1/drive/folders?parentId=root
 * Lists non-trashed folders inside the specified parent folder in the user's Google Drive.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuthorizedUser(request);
  if (!auth.ok) {
    return auth.response;
  }

  const rawParentId = request.nextUrl.searchParams.get("parentId")?.trim();
  const parentId = rawParentId && rawParentId.length > 0 ? rawParentId : "root";

  if (parentId.length > 200 || !/^[a-zA-Z0-9_-]+$/.test(parentId)) {
    return apiError(400, "VALIDATION_ERROR", "Invalid parentId parameter.");
  }

  const query = `'${escapeDriveQueryLiteral(parentId)}' in parents and mimeType = '${FOLDER_MIME_TYPE}' and trashed = false`;
  const params = new URLSearchParams({
    q: query,
    spaces: "drive",
    orderBy: "name asc",
    pageSize: "100",
    fields: "files(id,name)",
  });

  try {
    const res = await driveFetch(
      `${DRIVE_API_BASE}/files?${params.toString()}`,
      auth.user.accessToken
    );

    const data = (await res.json()) as DriveFolderListResponse;
    return NextResponse.json(
      {
        parentId,
        folders: data.files ?? [],
      },
      { status: 200 }
    );
  } catch (err) {
    if (err instanceof DriveApiError && err.status === 401) {
      return apiError(
        401,
        "UNAUTHORIZED",
        "Your Google Drive authorization expired. Please sign in again."
      );
    }
    if (err instanceof DriveApiError && err.status === 403) {
      return apiError(
        403,
        "DRIVE_SCOPE_REQUIRED",
        "Google Drive folder browsing requires updated permissions. Please sign out and sign back in."
      );
    }
    console.error("[api/v1/drive/folders] Drive list failed:", err);
    return apiError(
      502,
      "DRIVE_SYNC_FAILED",
      "Failed to list folders from Google Drive."
    );
  }
}

/**
 * POST /api/v1/drive/folders
 * Creates a new folder in the user's Google Drive (inside parentId or My Drive root).
 */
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

  const parsed = CreateFolderSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      400,
      "VALIDATION_ERROR",
      "Invalid folder creation payload.",
      zodErrorToDetails(parsed.error)
    );
  }

  const { name, parentId } = parsed.data;
  if (parentId && !/^[a-zA-Z0-9_-]+$/.test(parentId)) {
    return apiError(400, "VALIDATION_ERROR", "Invalid parentId parameter.");
  }

  try {
    const res = await driveFetch(
      `${DRIVE_API_BASE}/files?fields=id,name`,
      auth.user.accessToken,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json; charset=UTF-8",
        },
        body: JSON.stringify({
          name,
          mimeType: FOLDER_MIME_TYPE,
          ...(parentId && parentId !== "root" ? { parents: [parentId] } : {}),
        }),
      }
    );

    const folder = (await res.json()) as DriveFolderItem;
    return NextResponse.json({ folder }, { status: 201 });
  } catch (err) {
    if (err instanceof DriveApiError && err.status === 401) {
      return apiError(
        401,
        "UNAUTHORIZED",
        "Your Google Drive authorization expired. Please sign in again."
      );
    }
    console.error("[api/v1/drive/folders] Drive create failed:", err);
    return apiError(
      502,
      "DRIVE_SYNC_FAILED",
      "Failed to create folder in Google Drive."
    );
  }
}
