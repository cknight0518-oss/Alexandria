const NAMED_XML_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

/**
 * Decodes XML character entities in a single pass so nested encodings
 * such as `&amp;lt;` decode once to `&lt;` instead of `<`.
 */
export function decodeXmlEntities(raw: string): string {
  return raw
    .replace(
      /&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi,
      (match, entity: string) => {
        const lower = entity.toLowerCase();
        if (lower in NAMED_XML_ENTITIES) {
          return NAMED_XML_ENTITIES[lower];
        }
        if (lower.startsWith("#x")) {
          const codePoint = Number.parseInt(lower.slice(2), 16);
          if (
            !Number.isInteger(codePoint) ||
            codePoint < 0 ||
            codePoint > 0x10ffff
          ) {
            return match;
          }
          return String.fromCodePoint(codePoint);
        }
        if (lower.startsWith("#")) {
          const codePoint = Number.parseInt(lower.slice(1), 10);
          if (
            !Number.isInteger(codePoint) ||
            codePoint < 0 ||
            codePoint > 0x10ffff
          ) {
            return match;
          }
          return String.fromCodePoint(codePoint);
        }
        return match;
      }
    )
    .replace(/\s+/g, " ")
    .trim();
}
