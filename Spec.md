# Master Build Specification: Alexandria

## 1. Project Overview & Core Value
Build **Alexandria**, an invite-only, 8-bit RPG-themed Progressive Web App (PWA) for personal and close-friend use that turns Standard Ebooks' public-domain catalog into a tactile, animated private library. Users authenticate via an invite-only Google OAuth allowlist, configure their personal reading tastes and `@kindle.com` delivery address, browse/search/sort a static catalog with zero database latency, and push any title with one tap to their Kindle (`@kindle.com`) and/or a dedicated `/Standard Ebooks` folder in their own Google Drive (for direct import into Gemini Notebook or Google Play Books).

---

## 2. Architecture & Package Pinning (Approach 2)
*   **Frontend & Serverless Runtime:** Next.js (App Router, TypeScript, Tailwind CSS) deployed on **Vercel**.
*   **Exact Auth Package:** Install `next-auth@beta` (specifically `5.0.0-beta.32` or newer). Do **not** install `next-auth@latest` (which pulls v4 and breaks App Router handlers).
*   **Zero Central Database:** Public catalog metadata is pre-compiled into `public/data/catalog.json` (fetched at runtime on the client—never statically ES-imported into a client bundle). All per-user preferences, taste profiles, TBR lists, and sent histories live inside each user's own Google Drive (`/Standard Ebooks/library-state.json`).
*   **Auth & Invite Gate:** Auth.js v5 with Google Provider using encrypted JWT sessions. Separates authentication (`401` unauthenticated) from authorization (`403` email not in `ALLOWED_EMAILS`).
*   **Delivery Pipeline:** Authenticated Node.js serverless route (`/api/v1/deliver`) fetches the compatible `.epub` from `standardebooks.org`, verifies binary EPUB/ZIP integrity, emails it via **Nodemailer + Gmail SMTP** to the user's `@kindle.com` address, optionally uploads a copy to the user's Google Drive `/Standard Ebooks` folder, and updates `library-state.json` via conflict-safe read-mutate-write.

---

## 3. Environment Variables (Vercel & Local `.env.local`)
Auth.js v5 auto-infers `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`. Use these exact variable names:
```bash
# Auth & Invite Gate (Auth.js v5)
AUTH_SECRET=                  # Generate via: openssl rand -base64 32
AUTH_GOOGLE_ID=               # Google Cloud OAuth 2.0 Client ID
AUTH_GOOGLE_SECRET=           # Google Cloud OAuth 2.0 Client Secret
ALLOWED_EMAILS=               # Comma-separated Gmail allowlist (e.g., chris@gmail.com,friend@gmail.com)

# Central Kindle Mailer (Dedicated Gmail Account + 16-char 2FA App Password)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=                    # your-dedicated-relay@gmail.com
SMTP_PASS=                    # 16-character Google App Password
SMTP_FROM="Alexandria <your-dedicated-relay@gmail.com>"