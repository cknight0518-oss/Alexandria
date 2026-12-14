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
  type SavedMediaSnapshot,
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
  if (err instanceof DriveApiError && err.status === 409) {
    return apiError(
      409,
      "CONFLICT",
      "Your library was updated elsewhere. Please try again."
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
    const { state } = await readLibraryState(auth.user.accessToken, {
      userEmail: auth.user.email,
    });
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

        if (patch.musicTastes !== undefined) {
          next.musicTastes = {
            eras: Array.from(new Set(patch.musicTastes.eras)),
            instruments: Array.from(new Set(patch.musicTastes.instruments)),
            moods: Array.from(new Set(patch.musicTastes.moods)),
            completed: patch.musicTastes.completed ?? true,
          };
        }

        if (patch.artTastes !== undefined) {
          next.artTastes = {
            movements: Array.from(new Set(patch.artTastes.movements)),
            mediums: Array.from(new Set(patch.artTastes.mediums)),
            subjects: Array.from(new Set(patch.artTastes.subjects)),
            completed: patch.artTastes.completed ?? true,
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

        if (patch.savedMediaAction !== undefined) {
          const { collection, action, id, snapshot } = patch.savedMediaAction;
          const targetKey =
            collection === "audio"
              ? "savedAudio"
              : collection === "scores"
                ? "savedScores"
                : "savedArt";

          if (action === "remove") {
            next[targetKey] = next[targetKey].filter((item) => item.id !== id);
          } else if (snapshot) {
            const entry: SavedMediaSnapshot = {
              id: snapshot.id,
              title: snapshot.title,
              creator: snapshot.creator,
              ...(snapshot.thumbUrl ? { thumbUrl: snapshot.thumbUrl } : {}),
              ...(snapshot.sourceUrl ? { sourceUrl: snapshot.sourceUrl } : {}),
              savedAt: snapshot.savedAt ?? new Date().toISOString(),
            };
            next[targetKey] = [
              entry,
              ...next[targetKey].filter((item) => item.id !== entry.id),
            ];
          }
        }

        if (patch.exhibitAction !== undefined) {
          const { exhibitId, name, action, itemId, snapshot } =
            patch.exhibitAction;
          if (action === "create" && name) {
            if (!next.exhibits[exhibitId]) {
              next.exhibits[exhibitId] = {
                name,
                items: [],
                createdAt: new Date().toISOString(),
              };
            } else {
              next.exhibits[exhibitId].name = name;
            }
          } else if (action === "delete") {
            delete next.exhibits[exhibitId];
          } else if (action === "add_item" && snapshot) {
            const exhibit =
              next.exhibits[exhibitId] ??
              (next.exhibits[exhibitId] = {
                name: name || exhibitId,
                items: [],
                createdAt: new Date().toISOString(),
              });
            const entry: SavedMediaSnapshot = {
              id: snapshot.id,
              title: snapshot.title,
              creator: snapshot.creator,
              ...(snapshot.thumbUrl ? { thumbUrl: snapshot.thumbUrl } : {}),
              ...(snapshot.sourceUrl ? { sourceUrl: snapshot.sourceUrl } : {}),
              savedAt: snapshot.savedAt ?? new Date().toISOString(),
            };
            exhibit.items = [
              entry,
              ...exhibit.items.filter((item) => item.id !== entry.id),
            ];
          } else if (action === "remove_item" && itemId) {
            const exhibit = next.exhibits[exhibitId];
            if (exhibit) {
              exhibit.items = exhibit.items.filter((item) => item.id !== itemId);
            }
          }
        }

        if (patch.wingFolderAction !== undefined) {
          const { wing, folderId, folderName } = patch.wingFolderAction;
          if (!next.wingFolders) {
            next.wingFolders = {};
          }
          if (folderId && folderName) {
            next.wingFolders[wing] = {
              id: folderId,
              name: folderName,
              isCustom: true,
            };
          } else {
            delete next.wingFolders[wing];
          }
        }

        return next;
      },
      { userEmail: auth.user.email }
    );

    const payload: StatePatchResponse = { state };
    return NextResponse.json(payload, { status: 200 });
  } catch (err) {
    return handleDriveError(err);
  }
}
