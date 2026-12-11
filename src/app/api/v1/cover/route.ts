import { NextResponse, type NextRequest } from "next/server";

export const runtime = "nodejs";

const ALLOWED_PREFIX = "https://standardebooks.org/images/covers/";
const ALLOWED_EXT = /\.(jpg|jpeg|png|webp)$/i;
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

  try {
    const upstream = await fetch(normalized, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "image/avif,image/webp,image/jpeg,image/*,*/*",
      },
      redirect: "follow",
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Upstream returned ${upstream.status}` },
        { status: 502 }
      );
    }

    const contentType = upstream.headers.get("content-type") || "image/jpeg";
    const buffer = await upstream.arrayBuffer();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        // Standard Ebooks cover paths include a 40-char SHA, making them immutable.
        "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch cover image" },
      { status: 502 }
    );
  }
}
