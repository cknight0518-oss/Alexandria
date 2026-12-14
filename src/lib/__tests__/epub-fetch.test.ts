import { describe, expect, it } from "vitest";
import {
  extractCompatibleEpubHref,
  extractMetaRefreshEpubUrl,
  isValidEpubBinary,
  sanitizeEpubFilename,
} from "@/lib/epub-fetch";

describe("isValidEpubBinary", () => {
  it("accepts ZIP magic bytes even with generic content-type", () => {
    const zipBuf = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    expect(isValidEpubBinary(zipBuf, "application/octet-stream")).toBe(true);
    expect(isValidEpubBinary(zipBuf, null)).toBe(true);
  });

  it("accepts application/epub+zip content-type for non-HTML buffers", () => {
    const buf = Buffer.from([0x00, 0x01, 0x02, 0x03, 0x04]);
    expect(
      isValidEpubBinary(buf, "application/epub+zip; charset=binary")
    ).toBe(true);
  });

  it("rejects HTML/XML responses even if content-type claims epub", () => {
    expect(
      isValidEpubBinary(
        Buffer.from("<!DOCTYPE html><html><body>Error</body></html>"),
        "application/epub+zip"
      )
    ).toBe(false);
    expect(
      isValidEpubBinary(
        Buffer.from("  <html><body>Blocked</body></html>"),
        "application/epub+zip"
      )
    ).toBe(false);
    expect(
      isValidEpubBinary(
        Buffer.from('<?xml version="1.0"?><error/>'),
        "application/epub+zip"
      )
    ).toBe(false);
  });

  it("rejects buffers shorter than 4 bytes or arbitrary text", () => {
    expect(isValidEpubBinary(Buffer.from([0x50, 0x4b]), null)).toBe(false);
    expect(
      isValidEpubBinary(Buffer.from("plain text error"), "text/plain")
    ).toBe(false);
  });
});

describe("extractMetaRefreshEpubUrl", () => {
  it("extracts a valid Standard Ebooks meta refresh URL", () => {
    const html = `<!DOCTYPE html><html><head>
      <meta http-equiv="refresh" content="0; url=/ebooks/jane-austen/pride-and-prejudice/downloads/book.epub?source=download&download-token=abc123">
    </head></html>`;
    expect(extractMetaRefreshEpubUrl(html)).toBe(
      "https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice/downloads/book.epub?source=download&download-token=abc123"
    );
  });

  it("rejects meta refresh URLs pointing to other origins", () => {
    const html = `<meta http-equiv="refresh" content="0; url=https://evil.example.com/ebooks/book.epub">`;
    expect(extractMetaRefreshEpubUrl(html)).toBeNull();
  });

  it("rejects meta refresh URLs outside /ebooks/ on standardebooks.org", () => {
    const html = `<meta http-equiv="refresh" content="0; url=https://standardebooks.org/login">`;
    expect(extractMetaRefreshEpubUrl(html)).toBeNull();
  });

  it("returns null when no meta refresh tag is present", () => {
    expect(extractMetaRefreshEpubUrl("<html><body>Hello</body></html>")).toBeNull();
  });
});

describe("extractCompatibleEpubHref", () => {
  it("prefers compatible .epub over _advanced.epub and .kepub.epub", () => {
    const html = `
      <a href="/ebooks/a/b/downloads/book_advanced.epub">Advanced</a>
      <a href="/ebooks/a/b/downloads/book.kepub.epub">Kobo</a>
      <a href="/ebooks/a/b/downloads/book.epub">Compatible</a>
    `;
    expect(extractCompatibleEpubHref(html)).toBe(
      "https://standardebooks.org/ebooks/a/b/downloads/book.epub?source=download"
    );
  });

  it("falls back to first candidate if only advanced/kepub links exist", () => {
    const html = `<a href="/ebooks/a/b/downloads/book_advanced.epub">Advanced</a>`;
    expect(extractCompatibleEpubHref(html)).toBe(
      "https://standardebooks.org/ebooks/a/b/downloads/book_advanced.epub?source=download"
    );
  });

  it("returns null when no .epub links are present", () => {
    expect(extractCompatibleEpubHref('<a href="/ebooks/a/b">Read</a>')).toBeNull();
  });
});

describe("sanitizeEpubFilename", () => {
  it("strips illegal filename characters and collapses whitespace", () => {
    expect(
      sanitizeEpubFilename('Jane: "Austen"', "Pride / Prejudice? <1813>...")
    ).toBe("Jane Austen - Pride Prejudice 1813.epub");
  });

  it("truncates overly long filenames to at most 180 chars before .epub", () => {
    const result = sanitizeEpubFilename("A".repeat(120), "B".repeat(120));
    expect(result.endsWith(".epub")).toBe(true);
    expect(result.length).toBeLessThanOrEqual(185);
  });
});
