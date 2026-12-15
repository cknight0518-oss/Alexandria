import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireAuthorizedUser = vi.fn();

vi.mock("@/lib/auth-guard", () => ({
  requireAuthorizedUser: (...args: unknown[]) =>
    mockRequireAuthorizedUser(...args),
}));

import { GET } from "@/app/api/v2/literature/librivox/route";

function makeRawBook(id: string, title: string, author: string) {
  return {
    id,
    title,
    totaltimesecs: 3600,
    authors: [{ first_name: "", last_name: author }],
    sections: [
      {
        id: `${id}-1`,
        section_number: "1",
        title: "Chapter 1",
        listen_url: "https://archive.org/download/test/ch1.mp3",
        playtime: "3600",
      },
    ],
  };
}

describe("GET /api/v2/literature/librivox (1.8)", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchMock);
    mockRequireAuthorizedUser.mockResolvedValue({
      ok: true,
      user: { email: "reader@example.com", accessToken: "token" },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps title matches ahead of newer author matches for q searches", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            books: [makeRawBook("50", "Pride and Prejudice", "Jane Austen")],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            books: [makeRawBook("9999", "Unrelated Newer Book", "Pride")],
          }),
          { status: 200 }
        )
      );

    const req = new NextRequest(
      "http://localhost:3000/api/v2/literature/librivox?q=Pride"
    );
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.audiobooks.map((b: { id: string }) => b.id)).toEqual([
      "50",
      "9999",
    ]);
  });
});
