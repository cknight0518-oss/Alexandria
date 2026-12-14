export class ResponseTooLargeError extends Error {
  readonly maxBytes: number;
  readonly receivedBytes?: number;

  constructor(maxBytes: number, receivedBytes?: number) {
    super(
      receivedBytes !== undefined
        ? `Response size (${receivedBytes} bytes) exceeds limit of ${maxBytes} bytes.`
        : `Response exceeds maximum allowed size of ${maxBytes} bytes.`
    );
    this.name = "ResponseTooLargeError";
    this.maxBytes = maxBytes;
    this.receivedBytes = receivedBytes;
  }
}

/**
 * Reads a fetch Response body into a Buffer while enforcing a strict byte cap.
 * Rejects immediately if `Content-Length` exceeds `maxBytes`, and aborts streaming
 * as soon as the cumulative chunk size passes `maxBytes`.
 */
export async function readBodyWithLimit(
  response: Response,
  maxBytes: number
): Promise<Buffer> {
  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      if (response.body) {
        await response.body.cancel().catch(() => {});
      }
      throw new ResponseTooLargeError(maxBytes, declaredLength);
    }
  }

  if (!response.body) {
    const buf = Buffer.from(await response.arrayBuffer());
    if (buf.length > maxBytes) {
      throw new ResponseTooLargeError(maxBytes, buf.length);
    }
    return buf;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new ResponseTooLargeError(maxBytes, total);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks, total);
}
