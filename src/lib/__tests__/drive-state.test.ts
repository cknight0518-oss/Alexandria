import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DriveApiError, mutateLibraryState } from "@/lib/drive-state";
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
});
