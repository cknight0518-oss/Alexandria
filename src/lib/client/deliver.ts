import type { ApiErrorBody, ApiErrorCode } from "@/lib/api-error";
import type { DeliverInput, DeliverResponse } from "@/types/deliver";
import type { LibraryState } from "@/types/state";

export type DeliverItemsResult =
  | { ok: true; data: DeliverResponse }
  | { ok: false; code?: ApiErrorCode; message: string; state?: LibraryState };

export async function deliverItems(
  input: DeliverInput,
  fallbackErrorMessage = "Delivery failed."
): Promise<DeliverItemsResult> {
  try {
    const res = await fetch("/api/v1/deliver", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });

    const body = (await res.json().catch(() => null)) as
      | DeliverResponse
      | ApiErrorBody
      | null;

    if (!res.ok) {
      const errorBody = body && "error" in body ? body : null;
      return {
        ok: false,
        code: errorBody?.error?.code,
        message: errorBody?.error?.message ?? fallbackErrorMessage,
        ...(errorBody?.state ? { state: errorBody.state } : {}),
      };
    }

    if (!body || !("state" in body) || !("delivered" in body)) {
      return { ok: false, message: fallbackErrorMessage };
    }

    return { ok: true, data: body };
  } catch {
    return {
      ok: false,
      message: "Network error while delivering item. Please try again.",
    };
  }
}
