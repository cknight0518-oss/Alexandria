import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { isEmailAllowed } from "@/lib/allowlist";
import { refreshGoogleAccessToken } from "@/lib/google-token";

const TOKEN_REFRESH_BUFFER_MS = 60_000;

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: {
    strategy: "jwt",
  },
  providers: [
    Google({
      authorization: {
        params: {
          scope:
            "openid email profile https://www.googleapis.com/auth/drive",
          access_type: "offline",
          prompt: "consent",
          response_type: "code",
        },
      },
    }),
  ],
  callbacks: {
    async signIn({ user, profile }) {
      const email = profile?.email ?? user.email;
      const emailVerified =
        profile && "email_verified" in profile
          ? profile.email_verified !== false
          : true;

      if (!emailVerified || !isEmailAllowed(email)) {
        return "/?authError=AccessDenied";
      }
      return true;
    },

    async jwt({ token, account }) {
      // Initial sign-in: persist Google OAuth tokens into the encrypted JWT.
      if (account) {
        return {
          ...token,
          accessToken: account.access_token,
          expiresAt: account.expires_at,
          refreshToken: account.refresh_token ?? token.refreshToken,
          error: undefined,
        };
      }

      // Access token is still valid.
      if (
        token.accessToken &&
        typeof token.expiresAt === "number" &&
        Date.now() < token.expiresAt * 1000 - TOKEN_REFRESH_BUFFER_MS
      ) {
        return token;
      }

      // Expired access token: attempt refresh if we have a refreshToken.
      if (!token.refreshToken) {
        return {
          ...token,
          error: "RefreshTokenError" as const,
        };
      }

      try {
        const refreshed = await refreshGoogleAccessToken(token.refreshToken);
        return {
          ...token,
          accessToken: refreshed.accessToken,
          expiresAt: refreshed.expiresAt,
          // Preserve existing refreshToken if Google omits refresh_token.
          refreshToken: refreshed.refreshToken ?? token.refreshToken,
          error: undefined,
        };
      } catch (err) {
        console.error("[auth] Failed to refresh Google access token:", err);
        return {
          ...token,
          error: "RefreshTokenError" as const,
        };
      }
    },

    async session({ session, token }) {
      // Never expose raw OAuth accessToken or refreshToken to the browser.
      session.allowed = isEmailAllowed(session.user?.email ?? token.email);
      if (token.error) {
        session.error = token.error;
      }
      return session;
    },
  },
});
