import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_LIBRARY_STATE } from "@/types/state";

const mockRequireAuthorizedUser = vi.fn();
const mockReadLibraryState = vi.fn();
const mockMutateLibraryState = vi.fn();
const mockResolveWingDriveFolder = vi.fn();
const mockUploadFileToDrive = vi.fn();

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
  uploadFileToDrive: (...args: unknown[]) => mockUploadFileToDrive(...args),
}));

import { POST } from "@/app/api/v2/drive/save/route";

function makeRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost:3000/api/v2/drive/save", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/v2/drive/save", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchMock);

    mockRequireAuthorizedUser.mockResolvedValue({
      ok: true,
      user: { email: "reader@example.com", accessToken: "test-token" },
    });

    mockReadLibraryState.mockResolvedValue({
      state: structuredClone(DEFAULT_LIBRARY_STATE),
      fileId: "state-file-id",
      folderId: "root-folder-id",
    });

    mockResolveWingDriveFolder.mockResolvedValue({
      folderId: "art-folder-id",
      folderName: "Art",
      shouldCache: false,
    });

    mockUploadFileToDrive.mockResolvedValue({
      fileId: "uploaded-file-1",
      alreadyExisted: false,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejects upstream text/html even when client sends mimeType image/jpeg (1.3)", async () => {
    const htmlBytes = Buffer.from(
      "<!DOCTYPE html><html><body>" + "Blocked ".repeat(50) + "</body></html>"
    );
    fetchMock.mockResolvedValue(
      new Response(htmlBytes, {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      })
    );

    const res = await POST(
      makeRequest({
        url: "https://www.artic.edu/iiif/2/abc/full/843,/0/default.jpg",
        filename: "Painting.jpg",
        sourceId: "aic:1001",
        wing: "art",
        mimeType: "image/jpeg",
      })
    );

    expect(res.status).toBe(422);
    expect(mockUploadFileToDrive).not.toHaveBeenCalled();
  });

  it("accepts a valid JPEG and uploads it to Drive (1.3)", async () => {
    const jpeg = Buffer.alloc(512, 0x00);
    jpeg[0] = 0xff;
    jpeg[1] = 0xd8;
    jpeg[2] = 0xff;

    fetchMock.mockResolvedValue(
      new Response(jpeg, {
        status: 200,
        headers: { "content-type": "image/jpeg" },
      })
    );

    const res = await POST(
      makeRequest({
        url: "https://openaccess-cdn.clevelandart.org/1234/1234_web.jpg",
        filename: "Painting.jpg",
        sourceId: "cma:1234",
        wing: "art",
        mimeType: "image/jpeg",
      })
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.fileId).toBe("uploaded-file-1");
    expect(mockUploadFileToDrive).toHaveBeenCalledTimes(1);
  });

  it("accepts an MP3 whose frame sync comes after leading padding bytes (1.3)", async () => {
    const mp3 = Buffer.alloc(1024, 0x00);
    mp3[512] = 0xff;
    mp3[513] = 0xfb; // 0xFB & 0xE0 === 0xE0

    fetchMock.mockResolvedValue(
      new Response(mp3, {
        status: 200,
        headers: { "content-type": "application/octet-stream" },
      })
    );

    const res = await POST(
      makeRequest({
        url: "https://archive.org/download/chopin-nocturne/nocturne.mp3",
        filename: "Chopin - Nocturne.mp3",
        sourceId: "ia:chopin-nocturne",
        wing: "audio",
        mimeType: "audio/mpeg",
      })
    );

    expect(res.status).toBe(200);
    expect(mockUploadFileToDrive).toHaveBeenCalledWith(
      expect.objectContaining({ mimeType: "audio/mpeg" })
    );
  });

  it("rejects mismatched file signature with 422 (1.3)", async () => {
    const notJpeg = Buffer.alloc(512, 0x41);
    fetchMock.mockResolvedValue(
      new Response(notJpeg, {
        status: 200,
        headers: { "content-type": "image/jpeg" },
      })
    );

    const res = await POST(
      makeRequest({
        url: "https://openaccess-cdn.clevelandart.org/1234/1234_web.jpg",
        filename: "Fake.jpg",
        sourceId: "cma:fake",
        wing: "art",
        mimeType: "image/jpeg",
      })
    );

    expect(res.status).toBe(422);
    expect(mockUploadFileToDrive).not.toHaveBeenCalled();
  });

  it("rejects oversized content-length before downloading body (1.3)", async () => {
    const pull = vi.fn();
    const cancel = vi.fn();
    const stream = new ReadableStream<Uint8Array>(
      { pull, cancel },
      { highWaterMark: 0 }
    );
    fetchMock.mockResolvedValue(
      new Response(stream, {
        status: 200,
        headers: {
          "content-type": "audio/mpeg",
          "content-length": String(60 * 1024 * 1024),
        },
      })
    );

    const res = await POST(
      makeRequest({
        url: "https://archive.org/download/symphony/full.mp3",
        filename: "Symphony.mp3",
        sourceId: "ia:symphony",
        wing: "audio",
        mimeType: "audio/mpeg",
      })
    );

    expect(res.status).toBe(413);
    expect(pull).not.toHaveBeenCalled();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(mockUploadFileToDrive).not.toHaveBeenCalled();
  });
});
