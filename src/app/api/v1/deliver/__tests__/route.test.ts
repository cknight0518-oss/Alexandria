import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_LIBRARY_STATE, type LibraryState } from "@/types/state";

const mockRequireAuthorizedUser = vi.fn();
const mockReadLibraryState = vi.fn();
const mockMutateLibraryState = vi.fn();
const mockResolveWingDriveFolder = vi.fn();
const mockUploadEpubToDrive = vi.fn();
const mockFetchVerifiedDocument = vi.fn();
const mockSendEpubsToKindle = vi.fn();

vi.mock("@/lib/auth-guard", () => ({
  requireAuthorizedUser: (...args: unknown[]) =>
    mockRequireAuthorizedUser(...args),
}));

vi.mock("@/lib/drive-state", () => ({
  DriveApiError: class DriveApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = "DriveApiError";
      this.status = status;
    }
  },
  readLibraryState: (...args: unknown[]) => mockReadLibraryState(...args),
  mutateLibraryState: (...args: unknown[]) => mockMutateLibraryState(...args),
  resolveWingDriveFolder: (...args: unknown[]) =>
    mockResolveWingDriveFolder(...args),
}));

vi.mock("@/lib/drive-upload", () => ({
  uploadEpubToDrive: (...args: unknown[]) => mockUploadEpubToDrive(...args),
}));

vi.mock("@/lib/epub-fetch", () => ({
  EpubFetchError: class EpubFetchError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "EpubFetchError";
    }
  },
  fetchVerifiedDocument: (...args: unknown[]) =>
    mockFetchVerifiedDocument(...args),
}));

vi.mock("@/lib/mailer", () => ({
  MailDeliveryError: class MailDeliveryError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "MailDeliveryError";
    }
  },
  sendEpubsToKindle: (...args: unknown[]) => mockSendEpubsToKindle(...args),
}));

import { POST } from "@/app/api/v1/deliver/route";

const sampleBook = {
  slug: "jane-austen/pride-and-prejudice",
  title: "Pride and Prejudice",
  author: "Jane Austen",
  epubUrl:
    "https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice/downloads/jane-austen_pride-and-prejudice.epub",
};

function makeRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost:3000/api/v1/deliver", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/v1/deliver", () => {
  let currentState: LibraryState;

  beforeEach(() => {
    vi.clearAllMocks();
    currentState = {
      ...structuredClone(DEFAULT_LIBRARY_STATE),
      kindleEmail: "reader@kindle.com",
      rev: 1,
    };

    mockRequireAuthorizedUser.mockResolvedValue({
      ok: true,
      user: { email: "reader@example.com", accessToken: "test-token" },
    });

    mockReadLibraryState.mockImplementation(async () => ({
      state: structuredClone(currentState),
      fileId: "state-file-id",
      folderId: "root-folder-id",
    }));

    mockMutateLibraryState.mockImplementation(
      async (
        _token: string,
        mutator: (current: LibraryState) => LibraryState
      ) => {
        const next = mutator(structuredClone(currentState));
        next.rev = currentState.rev + 1;
        currentState = next;
        return {
          state: structuredClone(currentState),
          fileId: "state-file-id",
          folderId: "root-folder-id",
        };
      }
    );

    mockResolveWingDriveFolder.mockResolvedValue({
      folderId: "books-folder-id",
      folderName: "Books",
      shouldCache: true,
    });

    mockFetchVerifiedDocument.mockResolvedValue({
      book: sampleBook,
      filename: "Jane Austen - Pride and Prejudice.epub",
      buffer: Buffer.from("PK\x03\x04dummy-epub"),
    });

    mockSendEpubsToKindle.mockResolvedValue(undefined);
  });

  it("records Kindle send and returns updated state in 502 when Drive upload fails (1.1)", async () => {
    mockUploadEpubToDrive.mockRejectedValue(new Error("Drive unavailable"));

    const res = await POST(
      makeRequest({
        books: [sampleBook],
        sendToKindle: true,
        saveToDrive: true,
      })
    );
    const body = await res.json();

    expect(res.status).toBe(502);
    expect(body.error.code).toBe("DRIVE_SYNC_FAILED");
    expect(body.error.message).toContain("emailed to Kindle");
    expect(mockSendEpubsToKindle).toHaveBeenCalledTimes(1);
    expect(mockMutateLibraryState).toHaveBeenCalledTimes(1);
    expect(body.state).toBeDefined();
    expect(body.state.sent[sampleBook.slug]).toMatchObject({
      destinations: ["kindle"],
    });
    expect(body.state.sent[sampleBook.slug].driveFileId).toBeUndefined();
  });

  it("returns 413 with updated state and cached Books folder when oversized fallback succeeds (1.4)", async () => {
    const oversizedBuffer = Buffer.alloc(19 * 1024 * 1024, 0x50);
    mockFetchVerifiedDocument.mockResolvedValue({
      book: sampleBook,
      filename: "Jane Austen - Pride and Prejudice.epub",
      buffer: oversizedBuffer,
    });
    mockUploadEpubToDrive.mockResolvedValue({ fileId: "drive-file-99" });

    const res = await POST(
      makeRequest({
        books: [sampleBook],
        sendToKindle: true,
        saveToDrive: true,
      })
    );
    const body = await res.json();

    expect(res.status).toBe(413);
    expect(body.error.code).toBe("ATTACHMENT_TOO_LARGE");
    expect(body.error.message).toContain("Saved to your Google Drive");
    expect(mockSendEpubsToKindle).not.toHaveBeenCalled();
    expect(body.state).toBeDefined();
    expect(body.state.sent[sampleBook.slug]).toMatchObject({
      destinations: ["drive"],
      driveFileId: "drive-file-99",
    });
    expect(body.state.wingFolders?.books).toEqual({
      id: "books-folder-id",
      name: "Books",
      isCustom: false,
    });
  });

  it("reports Drive failure accurately in 413 when oversized fallback upload fails (1.4)", async () => {
    const oversizedBuffer = Buffer.alloc(19 * 1024 * 1024, 0x50);
    mockFetchVerifiedDocument.mockResolvedValue({
      book: sampleBook,
      filename: "Jane Austen - Pride and Prejudice.epub",
      buffer: oversizedBuffer,
    });
    mockUploadEpubToDrive.mockRejectedValue(new Error("Quota exceeded"));

    const res = await POST(
      makeRequest({
        books: [sampleBook],
        sendToKindle: true,
        saveToDrive: true,
      })
    );
    const body = await res.json();

    expect(res.status).toBe(413);
    expect(body.error.code).toBe("ATTACHMENT_TOO_LARGE");
    expect(body.error.message).toContain("also failed");
    expect(body.error.message).not.toContain("Saved to your Google Drive");
    expect(body.state).toBeUndefined();
    expect(mockMutateLibraryState).not.toHaveBeenCalled();
  });

  it("allows Drive-only saves when Kindle rate limit is reached (1.5)", async () => {
    const now = new Date().toISOString();
    for (let i = 0; i < 15; i++) {
      currentState.sent[`book-${i}`] = {
        sentAt: now,
        destinations: ["kindle"],
      };
    }
    mockUploadEpubToDrive.mockResolvedValue({ fileId: "drive-only-file" });

    const res = await POST(
      makeRequest({
        books: [sampleBook],
        sendToKindle: false,
        saveToDrive: true,
      })
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.delivered[0].destinations).toEqual(["drive"]);
    expect(mockSendEpubsToKindle).not.toHaveBeenCalled();
  });

  it("does not count Drive-only records toward the Kindle rate limit (1.5)", async () => {
    const now = new Date().toISOString();
    for (let i = 0; i < 20; i++) {
      currentState.sent[`drive-book-${i}`] = {
        sentAt: now,
        destinations: ["drive"],
        driveFileId: `f-${i}`,
      };
    }

    const res = await POST(
      makeRequest({
        books: [sampleBook],
        sendToKindle: true,
        saveToDrive: false,
      })
    );

    expect(res.status).toBe(200);
    expect(mockSendEpubsToKindle).toHaveBeenCalledTimes(1);
  });

  it("rejects rate-limited Kindle requests before resolving Drive folders (1.5)", async () => {
    const now = new Date().toISOString();
    for (let i = 0; i < 15; i++) {
      currentState.sent[`kindle-book-${i}`] = {
        sentAt: now,
        destinations: ["kindle"],
      };
    }

    const res = await POST(
      makeRequest({
        books: [sampleBook],
        sendToKindle: true,
        saveToDrive: true,
      })
    );
    const body = await res.json();

    expect(res.status).toBe(429);
    expect(body.error.code).toBe("RATE_LIMITED");
    expect(body.error.message).toContain("15 Kindle deliveries per 10 minutes");
    expect(mockResolveWingDriveFolder).not.toHaveBeenCalled();
  });
});
