import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireAuthorizedUser = vi.fn();

vi.mock("@/lib/auth-guard", () => ({
  requireAuthorizedUser: (...args: unknown[]) =>
    mockRequireAuthorizedUser(...args),
}));

import { GET } from "@/app/api/v2/art/search/route";

describe("GET /api/v2/art/search (1.7)", () => {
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

  it("queries both Drawing and Print from CMA and filters AIC on-server without defaulting q to painting", async () => {
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes("clevelandart.org")) {
        const isDrawing = url.includes("type=Drawing");
        return new Response(
          JSON.stringify({
            data: [
              {
                id: isDrawing ? 1 : 2,
                title: isDrawing ? "Charcoal Study" : "Woodblock Print",
                type: isDrawing ? "Drawing" : "Print",
                images: { web: { url: "https://openaccess-cdn.clevelandart.org/1.jpg" } },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("api.artic.edu")) {
        const body = JSON.parse(String(init?.body));
        expect(body.q).toBeUndefined();
        expect(body.query.bool.filter).toEqual(
          expect.arrayContaining([
            { term: { is_public_domain: true } },
            {
              terms: {
                "artwork_type_title.keyword": ["Print", "Drawing and Watercolor"],
              },
            },
          ])
        );
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 100,
                title: "AIC Etching",
                artwork_type_title: "Print",
                image_id: "img-100",
                is_public_domain: true,
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const req = new NextRequest(
      "http://localhost:3000/api/v2/art/search?medium=Drawings+%26+Prints&page=1"
    );
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.artworks.map((a: { id: string }) => a.id)).toEqual([
      "cma:1",
      "aic:100",
      "cma:2",
    ]);
    expect(body.hasNext).toBe(false);
  });

  it("sets hasNext true when AIC returns a full raw page of 25", async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("clevelandart.org")) {
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          data: Array.from({ length: 25 }, (_, i) => ({
            id: i + 1,
            title: `Sculpture ${i + 1}`,
            artwork_type_title: "Sculpture",
            image_id: `img-${i + 1}`,
            is_public_domain: true,
          })),
        }),
        { status: 200 }
      );
    });

    const req = new NextRequest(
      "http://localhost:3000/api/v2/art/search?medium=Sculpture&page=1"
    );
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.hasNext).toBe(true);
  });
});
