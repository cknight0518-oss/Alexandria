import { NextResponse } from "next/server";
import type { ZodError } from "zod";
import type { LibraryState } from "@/types/state";

export type ApiErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "KINDLE_EMAIL_MISSING"
  | "EPUB_FETCH_FAILED"
  | "UPSTREAM_FETCH_FAILED"
  | "ATTACHMENT_TOO_LARGE"
  | "DRIVE_SYNC_FAILED"
  | "DRIVE_SCOPE_REQUIRED"
  | "MAIL_DELIVERY_FAILED"
  | "RATE_LIMITED"
  | "CONFLICT";

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
    details?: Record<string, string[]>;
  };
  state?: LibraryState;
}

export function apiError(
  status: number,
  code: ApiErrorCode,
  message: string,
  details?: Record<string, string[]>,
  extra?: { state?: LibraryState }
): NextResponse<ApiErrorBody> {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details && Object.keys(details).length > 0 ? { details } : {}),
      },
      ...(extra?.state ? { state: extra.state } : {}),
    },
    { status }
  );
}

export function zodErrorToDetails(error: ZodError): Record<string, string[]> {
  const details: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_root";
    if (!details[key]) {
      details[key] = [];
    }
    details[key].push(issue.message);
  }
  return details;
}
