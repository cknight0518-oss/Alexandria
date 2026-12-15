import { describe, expect, it } from "vitest";
import { DeliverSchema } from "@/types/deliver";

const validBook = {
  slug: "jane-austen/pride-and-prejudice",
  title: "Pride and Prejudice",
  author: "Jane Austen",
  epubUrl:
    "https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice/downloads/jane-austen_pride-and-prejudice.epub",
};

describe("DeliverSchema", () => {
  it("accepts allowed public-domain hosts for epubUrl and fallbackEpubUrl", () => {
    const allowedUrls = [
      "https://standardebooks.org/ebooks/a/b/downloads/c.epub",
      "https://www.gutenberg.org/ebooks/1342.epub.images",
      "https://gutenberg.pglaf.org/cache/epub/1342/pg1342.epub",
      "https://www.mutopiaproject.org/ftp/BachJS/BWV846/bwv846.pdf",
    ];

    for (const url of allowedUrls) {
      const result = DeliverSchema.safeParse({
        books: [{ ...validBook, epubUrl: url, fallbackEpubUrl: url }],
        sendToKindle: true,
        saveToDrive: false,
      });
      expect(result.success, `expected ${url} to be allowed`).toBe(true);
    }
  });

  it("rejects disallowed hosts for epubUrl and fallbackEpubUrl", () => {
    const disallowedUrls = [
      "https://evil.example.com/book.epub",
      "https://standardebooks.org.evil.com/ebooks/a.epub",
      "http://standardebooks.org/ebooks/a.epub",
      "https://www.mutopiaproject.org/not-ftp/score.pdf",
    ];

    for (const url of disallowedUrls) {
      expect(
        DeliverSchema.safeParse({
          books: [{ ...validBook, epubUrl: url }],
          sendToKindle: true,
        }).success,
        `expected ${url} to be rejected as epubUrl`
      ).toBe(false);

      expect(
        DeliverSchema.safeParse({
          books: [{ ...validBook, fallbackEpubUrl: url }],
          sendToKindle: true,
        }).success,
        `expected ${url} to be rejected as fallbackEpubUrl`
      ).toBe(false);
    }
  });

  it("requires at least one delivery destination", () => {
    expect(
      DeliverSchema.safeParse({
        books: [validBook],
        sendToKindle: false,
        saveToDrive: false,
      }).success
    ).toBe(false);

    expect(
      DeliverSchema.safeParse({
        books: [validBook],
        sendToKindle: false,
        saveToDrive: true,
      }).success
    ).toBe(true);
  });

  it("enforces book batch size limits (1..10)", () => {
    expect(
      DeliverSchema.safeParse({
        books: [],
        sendToKindle: true,
      }).success
    ).toBe(false);

    expect(
      DeliverSchema.safeParse({
        books: Array.from({ length: 11 }, (_, i) => ({
          ...validBook,
          slug: `book-${i}`,
        })),
        sendToKindle: true,
      }).success
    ).toBe(false);

    expect(
      DeliverSchema.safeParse({
        books: Array.from({ length: 10 }, (_, i) => ({
          ...validBook,
          slug: `book-${i}`,
        })),
        sendToKindle: true,
      }).success
    ).toBe(true);
  });
});
