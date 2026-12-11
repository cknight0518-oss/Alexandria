import { NextResponse, type NextRequest } from "next/server";
import { apiError, zodErrorToDetails } from "@/lib/api-error";
import { requireAuthorizedUser } from "@/lib/auth-guard";
import {
  DriveApiError,
  mutateLibraryState,
  readLibraryState,
} from "@/lib/drive-state";
import {
  PatchStateSchema,
  type StateGetResponse,
  type StatePatchResponse,
} from "@/types/state";

export const runtime = "nodejs";

function handleDriveError(err: unknown) {
  if (err instanceof DriveApiError && err.status === 401) {
    return apiError(
      401,
      "UNAUTHORIZED",
      "Your Google Drive authorization expired. Please sign in again."
    );
  }
  console.error("[api/v1/state] Drive sync error:", err);
  return apiError(
    502,
    "DRIVE_SYNC_FAILED",
    "Failed to sync library state with Google Drive."
  );
}

export async function GET(request: NextRequest) {
  const auth = await requireAuthorizedUser(request);
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const { state } = await readLibraryState(auth.user.accessToken);
    const payload: StateGetResponse = {
      state,
      senderAddress: process.env.SMTP_USER ?? "",
    };
    return NextResponse.json(payload, { status: 200 });
  } catch (err) {
    return handleDriveError(err);
  }
}

export async function PATCH(request: NextRequest) {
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

  const parsed = PatchStateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      400,
      "VALIDATION_ERROR",
      "Invalid library state update payload.",
      zodErrorToDetails(parsed.error)
    );
  }

  const patch = parsed.data;

  try {
    const { state } = await mutateLibraryState(
      auth.user.accessToken,
      (current) => {
        const next = structuredClone(current);

        if (patch.kindleEmail !== undefined) {
          next.kindleEmail = patch.kindleEmail.trim().toLowerCase();
        }

        if (patch.senderWhitelisted !== undefined) {
          next.senderWhitelisted = patch.senderWhitelisted;
        }

        if (patch.driveFolderId !== undefined) {
          const trimmedId = patch.driveFolderId.trim();
          if (trimmedId) {
            next.driveFolderId = trimmedId;
          } else {
            delete next.driveFolderId;
          }
        }

        if (patch.driveFolderName !== undefined) {
          const trimmedName = patch.driveFolderName.trim();
          if (trimmedName) {
            next.driveFolderName = trimmedName;
          } else {
            delete next.driveFolderName;
          }
        }

        if (patch.tastes !== undefined) {
          next.tastes = {
            broad: Array.from(new Set(patch.tastes.broad)),
            genres: Array.from(new Set(patch.tastes.genres)),
            moods: Array.from(new Set(patch.tastes.moods)),
          };
        }

        if (patch.tbrAction !== undefined) {
          const { slug, action } = patch.tbrAction;
          if (action === "add") {
            if (!next.tbr.includes(slug)) {
              next.tbr.push(slug);
            }
          } else {
            next.tbr = next.tbr.filter((item) => item !== slug);
          }
        }

        return next;
      }
    );

    const payload: StatePatchResponse = { state };
    return NextResponse.json(payload, { status: 200 });
  } catch (err) {
    return handleDriveError(err);
  }
}
