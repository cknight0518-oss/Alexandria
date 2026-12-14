import { NextResponse, type NextRequest } from "next/server";
import { requireAuthorizedUser } from "@/lib/auth-guard";
import { ResponseTooLargeError, readBodyWithLimit } from "@/lib/http";

export const runtime = "nodejs";

const ALLOWED_PREFIX = "https://www.mutopiaproject.org/ftp/";
const MAX_MIDI_BYTES = 512 * 1024; // 512 KB (typical MIDI is 5–50 KB)
const FETCH_TIMEOUT_MS = 10_000;

export async function GET(req: NextRequest) {
  const auth = await requireAuthorizedUser(req);
  if (!auth.ok) return auth.response;

  const rawUrl = req.nextUrl.searchParams.get("url")?.trim() ?? "";

  if (
    !rawUrl ||
    !rawUrl.startsWith(ALLOWED_PREFIX) ||
    !rawUrl.toLowerCase().endsWith(".mid")
  ) {
    return NextResponse.json(
      { error: "Invalid MIDI URL. Must be a Mutopia Project .mid file." },
      { status: 400 }
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: "Malformed URL." }, { status: 400 });
  }

  if (parsed.hostname !== "www.mutopiaproject.org") {
    return NextResponse.json({ error: "Disallowed host." }, { status: 400 });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const upstream = await fetch(parsed.toString(), {
      signal: controller.signal,
      headers: {
        "User-Agent": "Alexandria-Chiptune-Prototype/1.0",
      },
      next: { revalidate: 86_400 },
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Upstream returned ${upstream.status}` },
        { status: 502 }
      );
    }

    const buf = await readBodyWithLimit(upstream, MAX_MIDI_BYTES);
    if (buf.length < 14) {
      return NextResponse.json(
        { error: "MIDI file size out of bounds." },
        { status: 422 }
      );
    }

    // Verify Standard MIDI File header: "MThd" (0x4D 0x54 0x68 0x64)
    if (
      buf[0] !== 0x4d ||
      buf[1] !== 0x54 ||
      buf[2] !== 0x68 ||
      buf[3] !== 0x64
    ) {
      return NextResponse.json(
        { error: "Upstream response is not a valid Standard MIDI file." },
        { status: 422 }
      );
    }

    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": "audio/midi",
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (err) {
    if (err instanceof ResponseTooLargeError) {
      return NextResponse.json(
        { error: "MIDI file size out of bounds." },
        { status: 422 }
      );
    }
    console.error("[api/chiptune/midi] Failed to fetch MIDI:", err);
    return NextResponse.json(
      { error: "Failed to fetch MIDI file." },
      { status: 502 }
    );
  } finally {
    clearTimeout(timer);
  }
}
