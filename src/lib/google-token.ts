export const TOKEN_REFRESH_BUFFER_MS = 10 * 60_000;

export interface RefreshedGoogleTokens {
  accessToken: string;
  expiresAt: number;
  refreshToken: string;
}

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  error?: string;
  error_description?: string;
}

/**
 * Exchanges a Google OAuth refresh_token for a new access_token.
 * Always preserves the existing refreshToken if Google omits refresh_token in the response.
 */
export async function refreshGoogleAccessToken(
  existingRefreshToken: string
): Promise<RefreshedGoogleTokens> {
  const clientId = process.env.AUTH_GOOGLE_ID;
  const clientSecret = process.env.AUTH_GOOGLE_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("Missing AUTH_GOOGLE_ID or AUTH_GOOGLE_SECRET");
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
      refresh_token: existingRefreshToken,
    }),
    cache: "no-store",
  });

  const data = (await response.json()) as GoogleTokenResponse;

  if (!response.ok || !data.access_token || typeof data.expires_in !== "number") {
    const detail = data.error_description || data.error || `HTTP ${response.status}`;
    throw new Error(`Google token refresh failed: ${detail}`);
  }

  return {
    accessToken: data.access_token,
    expiresAt: Math.floor(Date.now() / 1000) + data.expires_in,
    refreshToken: data.refresh_token ?? existingRefreshToken,
  };
}
