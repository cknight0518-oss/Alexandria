import { describe, expect, it, vi } from "vitest";
import { ResponseTooLargeError, readBodyWithLimit } from "@/lib/http";

describe("readBodyWithLimit", () => {
  it("throws ResponseTooLargeError immediately when content-length exceeds maxBytes without reading chunks", async () => {
    const pull = vi.fn();
    const cancel = vi.fn();
    const stream = new ReadableStream<Uint8Array>({
      pull,
      cancel,
    });
    const response = new Response(stream, {
      headers: { "content-length": "1024" },
    });

    await expect(readBodyWithLimit(response, 100)).rejects.toBeInstanceOf(
      ResponseTooLargeError
    );
    expect(pull).not.toHaveBeenCalled();
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("cancels the stream and throws ResponseTooLargeError when streamed bytes exceed maxBytes", async () => {
    let chunksSent = 0;
    const cancel = vi.fn();
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        chunksSent++;
        controller.enqueue(new Uint8Array(60).fill(0x41));
        if (chunksSent >= 5) {
          controller.close();
        }
      },
      cancel,
    });
    const response = new Response(stream);

    await expect(readBodyWithLimit(response, 100)).rejects.toBeInstanceOf(
      ResponseTooLargeError
    );
    expect(chunksSent).toBe(2);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("returns the full concatenated Buffer when under the limit", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("Hello, "));
        controller.enqueue(new TextEncoder().encode("Alexandria!"));
        controller.close();
      },
    });
    const response = new Response(stream, {
      headers: { "content-length": "18" },
    });

    const buf = await readBodyWithLimit(response, 100);
    expect(buf.toString("utf8")).toBe("Hello, Alexandria!");
  });
});
