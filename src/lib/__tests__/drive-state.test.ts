import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DriveApiError,
  clearStateFileCache,
  mutateLibraryState,
  readLibraryState,
} from "@/lib/drive-state";
import { DEFAULT_LIBRARY_STATE } from "@/types/state";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("mutateLibraryState", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    clearStateFileCache();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function installDriveMock(opts: {
    modifiedTimesOnCheck: string[];
    initialRev?: number;
  }) {
    let checkIndex = 0;
    let patchCount = 0;
    let storedState = {
      ...structuredClone(DEFAULT_LIBRARY_STATE),
      rev: opts.initialRev ?? 1,
    };

    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      // 1. List queries: Alexandria folder or library-state.json
      if (method === "GET" && url.includes("/drive/v3/files?")) {
        if (url.includes("application%2Fvnd.google-apps.folder")) {
          return jsonResponse({
            files: [{ id: "root-folder-id", name: "Alexandria" }],
          });
        }
        return jsonResponse({
          files: [
            {
              id: "state-file-id",
              name: "library-state.json",
              modifiedTime: "2026-01-01T00:00:00.000Z",
            },
          ],
        });
      }

      // 2. Read state content (?alt=media)
      if (method === "GET" && url.includes("/files/state-file-id?alt=media")) {
        return jsonResponse(storedState);
      }

      // 3. Read latest modifiedTime (?fields=modifiedTime)
      if (
        method === "GET" &&
        url.includes("/files/state-file-id?fields=modifiedTime")
      ) {
        const modifiedTime =
          opts.modifiedTimesOnCheck[checkIndex] ??
          opts.modifiedTimesOnCheck[opts.modifiedTimesOnCheck.length - 1];
        checkIndex++;
        return jsonResponse({ modifiedTime });
      }

      // 4. Write state (PATCH uploadType=media)
      if (method === "PATCH" && url.includes("/files/state-file-id")) {
        patchCount++;
        storedState = JSON.parse(String(init?.body));
        return jsonResponse({ modifiedTime: "2026-01-01T00:01:00.000Z" });
      }

      throw new Error(`Unexpected fetch call: ${method} ${url}`);
    });

    return {
      getPatchCount: () => patchCount,
      getCheckCount: () => checkIndex,
    };
  }

  it("throws 409 after default maxAttempts (3) when modifiedTime always mismatches", async () => {
    const tracker = installDriveMock({
      modifiedTimesOnCheck: [
        "2026-01-01T00:00:01.000Z",
        "2026-01-01T00:00:02.000Z",
        "2026-01-01T00:00:03.000Z",
      ],
    });

    let caught: unknown;
    try {
      await mutateLibraryState("token", (s) => ({ ...s, tbr: ["book-1"] }));
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(DriveApiError);
    expect((caught as DriveApiError).status).toBe(409);
    expect(tracker.getCheckCount()).toBe(3);
    expect(tracker.getPatchCount()).toBe(0);
  });

  it("respects a custom maxAttempts option", async () => {
    const tracker = installDriveMock({
      modifiedTimesOnCheck: [
        "2026-01-01T00:00:01.000Z",
        "2026-01-01T00:00:02.000Z",
        "2026-01-01T00:00:03.000Z",
        "2026-01-01T00:00:04.000Z",
        "2026-01-01T00:00:05.000Z",
      ],
    });

    await expect(
      mutateLibraryState("token", (s) => s, { maxAttempts: 5 })
    ).rejects.toMatchObject({ status: 409 });

    expect(tracker.getCheckCount()).toBe(5);
    expect(tracker.getPatchCount()).toBe(0);
  });

  it("retries on first mismatch and performs exactly one write on second attempt", async () => {
    const tracker = installDriveMock({
      initialRev: 4,
      modifiedTimesOnCheck: [
        "2026-01-01T00:00:01.000Z", // mismatch on attempt 0
        "2026-01-01T00:00:00.000Z", // match on attempt 1
      ],
    });

    const result = await mutateLibraryState("token", (s) => ({
      ...s,
      tbr: ["pride-and-prejudice"],
    }));

    expect(tracker.getCheckCount()).toBe(2);
    expect(tracker.getPatchCount()).toBe(1);
    expect(result.state.rev).toBe(5);
    expect(result.state.tbr).toEqual(["pride-and-prejudice"]);
  });

  it("caches state file ID per userEmail and fetches metadata + media in parallel on hit (2.1)", async () => {
    let listCalls = 0;
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/drive/v3/files?")) {
        listCalls++;
        if (url.includes("application%2Fvnd.google-apps.folder")) {
          return jsonResponse({
            files: [{ id: "root-id", name: "Alexandria" }],
          });
        }
        return jsonResponse({
          files: [
            {
              id: "state-id",
              name: "library-state.json",
              modifiedTime: "2026-01-01T00:00:00.000Z",
            },
          ],
        });
      }
      if (url.includes("/files/state-id?fields=modifiedTime,trashed")) {
        return jsonResponse({
          modifiedTime: "2026-01-01T00:05:00.000Z",
          trashed: false,
        });
      }
      if (url.includes("/files/state-id?alt=media")) {
        return jsonResponse({ ...DEFAULT_LIBRARY_STATE, rev: 7 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const first = await readLibraryState("token", {
      userEmail: "reader@example.com",
    });
    expect(first.state.rev).toBe(7);
    expect(listCalls).toBe(2);

    const second = await readLibraryState("token", {
      userEmail: "reader@example.com",
    });
    expect(second.state.rev).toBe(7);
    expect(second.modifiedTime).toBe("2026-01-01T00:05:00.000Z");
    expect(listCalls).toBe(2); // No additional list queries on cache hit
  });

  it("invalidates cache and re-resolves when cached state file is trashed (2.1)", async () => {
    let trashedOld = false;
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/drive/v3/files?")) {
        if (url.includes("application%2Fvnd.google-apps.folder")) {
          return jsonResponse({
            files: [{ id: "root-id", name: "Alexandria" }],
          });
        }
        return jsonResponse({
          files: [
            {
              id: trashedOld ? "new-state-id" : "old-state-id",
              name: "library-state.json",
              modifiedTime: "2026-01-01T00:00:00.000Z",
            },
          ],
        });
      }
      if (url.includes("/files/old-state-id?fields=modifiedTime,trashed")) {
        return jsonResponse({
          modifiedTime: "2026-01-01T00:00:00.000Z",
          trashed: true,
        });
      }
      if (url.includes("/files/old-state-id?alt=media")) {
        return jsonResponse({ ...DEFAULT_LIBRARY_STATE, rev: 1 });
      }
      if (url.includes("/files/new-state-id?alt=media")) {
        return jsonResponse({ ...DEFAULT_LIBRARY_STATE, rev: 2 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const first = await readLibraryState("token", {
      userEmail: "reader@example.com",
    });
    expect(first.fileId).toBe("old-state-id");

    trashedOld = true;
    const second = await readLibraryState("token", {
      userEmail: "reader@example.com",
    });
    expect(second.fileId).toBe("new-state-id");
    expect(second.state.rev).toBe(2);
  });

  it("does not create /Alexandria folder when reading a legacy /Standard Ebooks state file (2.1)", async () => {
    let postCalls = 0;
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (method === "POST") {
        postCalls++;
        throw new Error("Should not create folder for legacy user");
      }
      if (url.includes("Alexandria")) {
        return jsonResponse({ files: [] });
      }
      if (url.includes("Standard+Ebooks")) {
        return jsonResponse({
          files: [{ id: "legacy-folder", name: "Standard Ebooks" }],
        });
      }
      if (url.includes("library-state.json")) {
        return jsonResponse({
          files: [
            {
              id: "legacy-state-file",
              name: "library-state.json",
              modifiedTime: "2026-01-01T00:00:00.000Z",
            },
          ],
        });
      }
      if (url.includes("/files/legacy-state-file?alt=media")) {
        return jsonResponse({ ...DEFAULT_LIBRARY_STATE, rev: 3 });
      }
      throw new Error(`Unexpected URL: ${method} ${url}`);
    });

    const handle = await readLibraryState("token", {
      userEmail: "legacy@example.com",
    });
    expect(handle.folderId).toBe("legacy-folder");
    expect(handle.fileId).toBe("legacy-state-file");
    expect(handle.state.rev).toBe(3);
    expect(postCalls).toBe(0);
  });
});
