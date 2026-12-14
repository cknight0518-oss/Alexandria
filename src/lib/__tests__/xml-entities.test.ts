import { describe, expect, it } from "vitest";
import { decodeXmlEntities } from "@/lib/xml-entities";

describe("decodeXmlEntities (4.3)", () => {
  it("decodes named, decimal, and hexadecimal entities in a single pass", () => {
    expect(
      decodeXmlEntities("Pride &amp; Prejudice &#39;1813&#x27; &quot;Vol. 1&quot; &apos;A&apos;")
    ).toBe(`Pride & Prejudice '1813' "Vol. 1" 'A'`);
    expect(decodeXmlEntities("&#x1F4DA; &#8212;")).toBe("📚 —");
  });

  it("does not double-decode &amp;lt; into <", () => {
    expect(decodeXmlEntities("&amp;lt;script&amp;gt;")).toBe("&lt;script&gt;");
  });

  it("leaves out-of-range numeric entities unchanged without throwing", () => {
    expect(decodeXmlEntities("bad &#999999999; and &#x110000; ok")).toBe(
      "bad &#999999999; and &#x110000; ok"
    );
  });
});
