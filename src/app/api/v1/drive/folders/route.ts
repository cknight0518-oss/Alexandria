import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiError, zodErrorToDetails } from "@/lib/api-error";
import { requireAuthorizedUser } from "@/lib/auth-guard";

export const runtime = "nodejs";

const DRIVE_API_BASE = "https://www.googleapis.com/drive/v3";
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

function escapeDriveQueryLiteral(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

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
    const res = await fetch(`${DRIVE_API_BASE}/files?${params.toString()}`, {
      headers: {
        Authorization: `Bearer ${auth.user.accessToken}`,
      },
      cache: "no-store",
    });

    if (res.status === 401) {
      return apiError(
        401,
        "UNAUTHORIZED",
        "Your Google Drive authorization expired. Please sign in again."
      );
    }

    if (res.status === 403) {
      return apiError(
        403,
        "DRIVE_SCOPE_REQUIRED",
        "Google Drive folder browsing requires updated permissions. Please sign out and sign back in."
      );
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error(
        "[api/v1/drive/folders] Drive list failed:",
        res.status,
        errText.slice(0, 300)
      );
      return apiError(
        502,
        "DRIVE_SYNC_FAILED",
        "Failed to list folders from Google Drive."
      );
    }

    const data = (await res.json()) as DriveFolderListResponse;
    return NextResponse.json(
      {
        parentId,
        folders: data.files ?? [],
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("[api/v1/drive/folders] Unexpected error:", err);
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
    const res = await fetch(`${DRIVE_API_BASE}/files?fields=id,name`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${auth.user.accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify({
        name,
        mimeType: FOLDER_MIME_TYPE,
        ...(parentId && parentId !== "root" ? { parents: [parentId] } : {}),
      }),
      cache: "no-store",
    });

    if (res.status === 401) {
      return apiError(
        401,
        "UNAUTHORIZED",
        "Your Google Drive authorization expired. Please sign in again."
      );
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error(
        "[api/v1/drive/folders] Drive create failed:",
        res.status,
        errText.slice(0, 300)
      );
      return apiError(
        502,
        "DRIVE_SYNC_FAILED",
        "Failed to create folder in Google Drive."
      );
    }

    const folder = (await res.json()) as DriveFolderItem;
    return NextResponse.json({ folder }, { status: 201 });
  } catch (err) {
    console.error("[api/v1/drive/folders] Unexpected create error:", err);
    return apiError(
      502,
      "DRIVE_SYNC_FAILED",
      "Failed to create folder in Google Drive."
    );
  }
}
