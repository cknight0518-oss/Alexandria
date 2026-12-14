import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import type { NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { isEmailAllowed } from "@/lib/allowlist";
import { apiError, type ApiErrorBody } from "@/lib/api-error";
import {
  refreshGoogleAccessToken,
  TOKEN_REFRESH_BUFFER_MS,
} from "@/lib/google-token";

interface CachedAccessToken {
  accessToken: string;
  expiresAt: number;
}

const refreshedTokenCache = new Map<string, CachedAccessToken>();

function hashRefreshToken(refreshToken: string): string {
  return createHash("sha256").update(refreshToken).digest("hex");
}

export interface AuthorizedUser {
  email: string;
  accessToken: string;
}

export type AuthGuardResult =
  | { ok: true; user: AuthorizedUser }
  | { ok: false; response: NextResponse<ApiErrorBody> };

/**
 * Enforces authentication (401) and ALLOWED_EMAILS authorization (403)
 * for /api/v1/* Node.js route handlers, ensuring a fresh Google access token
 * without leaking raw OAuth tokens to client sessions.
 */
export async function requireAuthorizedUser(
  request: NextRequest
): Promise<AuthGuardResult> {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    return {
      ok: false,
      response: apiError(
        500,
        "UNAUTHORIZED",
        "Authentication is not configured on the server."
      ),
    };
  }

  const secureCookie = request.cookies.has("__Secure-authjs.session-token");
  const token = await getToken({
    req: request,
    secret,
    secureCookie,
  });

  if (!token || !token.email) {
    return {
      ok: false,
      response: apiError(
        401,
        "UNAUTHORIZED",
        "You must sign in with Google to access Alexandria."
      ),
    };
  }

  if (!isEmailAllowed(token.email)) {
    return {
      ok: false,
      response: apiError(
        403,
        "FORBIDDEN",
        "This account is not on the Alexandria invite list."
      ),
    };
  }

  if (token.error === "RefreshTokenError") {
    return {
      ok: false,
      response: apiError(
        401,
        "UNAUTHORIZED",
        "Your Google session has expired. Please sign in again."
      ),
    };
  }

  let accessToken = token.accessToken;
  const isExpired =
    !accessToken ||
    typeof token.expiresAt !== "number" ||
    Date.now() >= token.expiresAt * 1000 - TOKEN_REFRESH_BUFFER_MS;

  if (isExpired) {
    if (!token.refreshToken) {
      return {
        ok: false,
        response: apiError(
          401,
          "UNAUTHORIZED",
          "Your Google Drive authorization expired. Please sign in again."
        ),
      };
    }

    const cacheKey = hashRefreshToken(token.refreshToken);
    const cached = refreshedTokenCache.get(cacheKey);
    if (
      cached &&
      Date.now() < cached.expiresAt * 1000 - TOKEN_REFRESH_BUFFER_MS
    ) {
      accessToken = cached.accessToken;
    } else {
      try {
        const refreshed = await refreshGoogleAccessToken(token.refreshToken);
        accessToken = refreshed.accessToken;
        refreshedTokenCache.set(cacheKey, {
          accessToken: refreshed.accessToken,
          expiresAt: refreshed.expiresAt,
        });
      } catch (err) {
        refreshedTokenCache.delete(cacheKey);
        console.error("[auth-guard] Token refresh failed:", err);
        return {
          ok: false,
          response: apiError(
            401,
            "UNAUTHORIZED",
            "Could not refresh your Google Drive token. Please sign in again."
          ),
        };
      }
    }
  }

  if (!accessToken) {
    return {
      ok: false,
      response: apiError(
        401,
        "UNAUTHORIZED",
        "Your Google Drive authorization expired. Please sign in again."
      ),
    };
  }

  return {
    ok: true,
    user: {
      email: token.email,
      accessToken,
    },
  };
}
