import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uploadFileToDrive } from "@/lib/drive-upload";

function jsonResponse(body: unknown, status = 200, headers?: HeadersInit): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

describe("uploadFileToDrive (1.6)", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reuses an existing file that matches by hashed axSrc appProperty", async () => {
    const sourceId = "cma:12345";
    const expectedHash = createHash("sha256").update(sourceId).digest("hex");

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        files: [
          {
            id: "different-work",
            name: "Monet - Water Lilies.jpg",
            appProperties: { axSrc: "other-hash" },
          },
          {
            id: "exact-match",
            name: "Renamed File.jpg",
            appProperties: { axSrc: expectedHash },
          },
        ],
      })
    );

    const result = await uploadFileToDrive({
      accessToken: "token",
      folderId: "folder-1",
      filename: "Monet - Water Lilies.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("jpeg-bytes"),
      sourceId,
    });

    expect(result).toEqual({ fileId: "exact-match", alreadyExisted: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const listUrl = String(fetchMock.mock.calls[0][0]);
    expect(listUrl).toContain("appProperties");
    expect(listUrl).toContain(expectedHash);
  });

  it("reuses a legacy file with the same name and no axSrc appProperty", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        files: [
          {
            id: "legacy-file",
            name: "Monet - Water Lilies.jpg",
          },
        ],
      })
    );

    const result = await uploadFileToDrive({
      accessToken: "token",
      folderId: "folder-1",
      filename: "Monet - Water Lilies.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("jpeg-bytes"),
      sourceId: "cma:12345",
    });

    expect(result).toEqual({ fileId: "legacy-file", alreadyExisted: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("uploads a new file with axSrc when existing same-name files have a different hash", async () => {
    const sourceId = "cma:67890";
    const expectedHash = createHash("sha256").update(sourceId).digest("hex");

    fetchMock
      // 1. Lookup returns only a different work with the same filename
      .mockResolvedValueOnce(
        jsonResponse({
          files: [
            {
              id: "other-work",
              name: "Monet - Water Lilies.jpg",
              appProperties: { axSrc: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" },
            },
          ],
        })
      )
      // 2. Resumable upload init
      .mockResolvedValueOnce(
        new Response(null, {
          status: 200,
          headers: { location: "https://www.googleapis.com/upload/session/123" },
        })
      )
      // 3. Resumable upload PUT
      .mockResolvedValueOnce(jsonResponse({ id: "newly-uploaded-id" }));

    const result = await uploadFileToDrive({
      accessToken: "token",
      folderId: "folder-1",
      filename: "Monet - Water Lilies.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("jpeg-bytes"),
      sourceId,
    });

    expect(result).toEqual({ fileId: "newly-uploaded-id", alreadyExisted: false });
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const initBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(initBody.appProperties).toEqual({ axSrc: expectedHash });
  });
});
