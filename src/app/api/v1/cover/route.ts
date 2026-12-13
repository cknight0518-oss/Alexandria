import { NextResponse, type NextRequest } from "next/server";

export const runtime = "nodejs";

const ALLOWED_PREFIX = "https://standardebooks.org/images/covers/";
const ALLOWED_EXT = /\.(jpg|jpeg|png|webp)$/i;
const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/avif",
]);
const FETCH_TIMEOUT_MS = 10_000;
const MAX_COVER_BYTES = 10 * 1024 * 1024;
const USER_AGENT =
  "AlexandriaLibrary/1.0 (+https://github.com/alexandria; personal public-domain library)";

export async function GET(request: NextRequest) {
  const rawUrl = request.nextUrl.searchParams.get("url");
  if (!rawUrl) {
    return NextResponse.json({ error: "Missing url parameter" }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: "Invalid url parameter" }, { status: 400 });
  }

  const normalized = parsed.toString();
  if (
    parsed.protocol !== "https:" ||
    parsed.hostname !== "standardebooks.org" ||
    !normalized.startsWith(ALLOWED_PREFIX) ||
    !ALLOWED_EXT.test(parsed.pathname)
  ) {
    return NextResponse.json(
      { error: "URL must be a Standard Ebooks cover image" },
      { status: 400 }
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const upstream = await fetch(normalized, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "image/avif,image/webp,image/jpeg,image/png,*/*;q=0.1",
      },
      redirect: "follow",
      signal: controller.signal,
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Upstream returned ${upstream.status}` },
        { status: 502 }
      );
    }

    const rawMime = (upstream.headers.get("content-type") ?? "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (!ALLOWED_IMAGE_MIMES.has(rawMime)) {
      return NextResponse.json(
        { error: "Upstream response is not a supported cover image" },
        { status: 422 }
      );
    }

    const contentLengthHeader = upstream.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredLength = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(declaredLength) && declaredLength > MAX_COVER_BYTES) {
        return NextResponse.json(
          { error: "Cover image exceeds maximum allowed size" },
          { status: 422 }
        );
      }
    }

    const buffer = await upstream.arrayBuffer();
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_COVER_BYTES) {
      return NextResponse.json(
        { error: "Cover image size out of bounds" },
        { status: 422 }
      );
    }

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": rawMime === "image/jpg" ? "image/jpeg" : rawMime,
        "X-Content-Type-Options": "nosniff",
        // Standard Ebooks cover paths include a 40-char SHA, making them immutable.
        "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch cover image" },
      { status: 502 }
    );
  } finally {
    clearTimeout(timer);
  }
}
