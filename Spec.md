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
```

---

## 4. Next.js & Image Configuration (`next.config.ts`)
*   Add `standardebooks.org` to `images.remotePatterns` (`protocol: "https"`, `hostname: "standardebooks.org"`).
*   Set `unoptimized: true` on book cover `<Image>` components (or globally in `images`) so 1,500+ remote covers do not exhaust Vercel Hobby's image optimization quota.
*   **Client Catalog Loading:** Load `/data/catalog.json` via client-side `fetch("/data/catalog.json")` inside a single top-level provider with browser caching—never `import catalog from "@/public/data/catalog.json"`.

---

## 5. Data Models & Schemas

### A. Static Catalog (`public/data/catalog.json`)
Generated once locally by `scripts/seed-catalog.ts` and updated nightly by `.github/workflows/sync-catalog.yml`.
```json
{
  "updatedAt": "2026-12-11T06:00:00.000Z",
  "count": 1540,
  "books": [
    {
      "slug": "lord-dunsany/the-king-of-elflands-daughter",
      "title": "The King of Elfland's Daughter",
      "author": "Lord Dunsany",
      "description": "Short summary extracted from the individual book page.",
      "subjects": ["Fantasy", "Fiction"],
      "moods": ["Cozy & Witty", "Dark & Atmospheric"],
      "wordCount": 78400,
      "estimatedPages": 285,
      "readingTimeMinutes": 314,
      "coverUrl": "[https://standardebooks.org/images/covers/lord-dunsany_the-king-of-elflands-daughter-cover.jpg](https://standardebooks.org/images/covers/lord-dunsany_the-king-of-elflands-daughter-cover.jpg)",
      "epubUrl": "[https://standardebooks.org/ebooks/lord-dunsany/the-king-of-elflands-daughter/downloads/lord-dunsany_the-king-of-elflands-daughter.epub?source=download](https://standardebooks.org/ebooks/lord-dunsany/the-king-of-elflands-daughter/downloads/lord-dunsany_the-king-of-elflands-daughter.epub?source=download)",
      "publishedAt": "2023-05-14"
    }
  ]
}
```
*   **Exact EPUB URL Rule:** Never synthesize `epubUrl` by joining `slug` with hyphens. Standard Ebooks joins author and title with underscores, appends translator slugs on translated works, and requires `?source=download` to return the binary file instead of an HTML interstitial. Always store the exact compatible EPUB `href` scraped from the book's page (`a[href$=".epub"]` or `a[href*=".epub?source=download"]`), normalized to include `?source=download`.
*   **Derived Catalog Metrics (Computed at Build Time):**
    *   `estimatedPages`: `Math.max(1, Math.round(wordCount / 275))`
    *   `readingTimeMinutes`: `Math.max(1, Math.round(wordCount / 250))`
    *   `moods`: Mapped deterministically from `subjects` + `description` keywords into curated buckets: `Swashbuckling`, `Cozy & Witty`, `Mind-Bending`, `Dark & Atmospheric`, `Epic History`, `Philosophical & Reflective`.

### B. Per-User State (`library-state.json` in Google Drive `/Standard Ebooks`)
```json
{
  "kindleEmail": "user@kindle.com",
  "senderWhitelisted": true,
  "tastes": {
    "broad": ["Fiction", "Nonfiction"],
    "genres": ["Speculative Fiction", "History", "Adventure"],
    "moods": ["Swashbuckling", "Mind-Bending"]
  },
  "tbr": ["yevgeny-zamyatin/we"],
  "sent": {
    "lord-dunsany/the-king-of-elflands-daughter": {
      "sentAt": "2026-12-11T14:22:00.000Z",
      "destinations": ["kindle", "drive"],
      "driveFileId": "1aBcDeFgHiJkLmNoPqRsTuVwXyZ"
    }
  }
}
```

---

## 6. Backend & API Specification

### Auth & Token Lifecycle (`auth.ts`)
*   Request scopes: `openid email profile https://www.googleapis.com/auth/drive.file` with `access_type: "offline"`, `prompt: "consent"`, and `response_type: "code"`.
*   In the `jwt` callback:
    *   On initial sign-in (`account`), persist `accessToken`, `expiresAt` (`account.expires_at`), and `refreshToken` (`account.refresh_token`).
    *   On subsequent requests where `Date.now() >= token.expiresAt * 1000`, POST to `https://oauth2.googleapis.com/token` using `token.refreshToken`. Preserve `refreshed.refresh_token ?? token.refreshToken` (Google omits `refresh_token` on refresh responses). If refresh fails, set `session.error = "RefreshTokenError"` so the UI prompts re-sign-in.
*   **Google Cloud OAuth Mode:** Keep the OAuth consent screen in **Testing** mode and add all friends' Gmail addresses under **Test Users**. This avoids Google's 2–3 day brand verification and public privacy-policy requirement. (Refresh tokens expire every 7 days in Testing mode; `prompt: "consent"` ensures a clean weekly re-auth.)

### Standard Error Envelope
All `/api/v1/*` routes validate inputs with **Zod** and return:
```ts
{
  "error": {
    "code": "UNAUTHORIZED" | "FORBIDDEN" | "VALIDATION_ERROR" | "KINDLE_EMAIL_MISSING" | "EPUB_FETCH_FAILED" | "ATTACHMENT_TOO_LARGE" | "DRIVE_SYNC_FAILED" | "MAIL_DELIVERY_FAILED" | "RATE_LIMITED",
    "message": "Human-readable explanation",
    "details"?: Record<string, string[]>
  }
}
```

### Endpoint 1: `GET /api/v1/state`
*   **Runtime:** `export const runtime = "nodejs"`
*   **Auth / Authz:** Valid session (`401` if missing) + email in `ALLOWED_EMAILS` (`403` if unlisted).
*   **Duplicate-Safe Drive Bootstrap:**
    1. Search Drive for folder `name = 'Standard Ebooks' and mimeType = 'application/vnd.google-apps.folder' and trashed = false` with `orderBy=createdTime asc` so the oldest canonical folder is always selected. Create it only if none exists.
    2. Search inside that folder for `name = 'library-state.json' and trashed = false` with `orderBy=createdTime asc`. Create an empty default state file only if none exists.
    3. On the client, load `/api/v1/state` once via a deduplicated top-level provider (or Server Component bootstrap) so React Strict Mode double-mounts in development do not race to create duplicate folders.
*   **Response (`200 OK`):** `{ "state": LibraryState, "senderAddress": process.env.SMTP_USER }` (never leak raw OAuth tokens or internal Drive IDs).

### Endpoint 2: `PATCH /api/v1/state`
*   **Runtime:** `export const runtime = "nodejs"`
*   **Auth / Authz:** Valid session + email in `ALLOWED_EMAILS`.
*   **Zod Request Body:**
    ```ts
    const PatchStateSchema = z.object({
      kindleEmail: z
        .string()
        .email()
        .refine((v) => v.toLowerCase().endsWith("@kindle.com"), {
          message: "Must be a valid @kindle.com address"
        })
        .optional(),
      senderWhitelisted: z.boolean().optional(),
      tastes: z
        .object({
          broad: z.array(z.string()).max(10),
          genres: z.array(z.string()).max(20),
          moods: z.array(z.string()).max(20)
        })
        .optional(),
      tbrAction: z
        .object({
          slug: z.string().min(1).max(200),
          action: z.enum(["add", "remove"])
        })
        .optional()
    });
    ```
*   **Behavior:** Conflict-safe **read-mutate-write** directly against the user's `library-state.json` on Drive. Returns `200 OK` with `{ "state": LibraryState }`.

### Endpoint 3: `POST /api/v1/deliver`
*   **Runtime & Timeout:** Explicitly export `export const runtime = "nodejs"` (required for Nodemailer TCP/TLS sockets) and `export const maxDuration = 60`.
*   **Auth / Authz:** Valid session + email in `ALLOWED_EMAILS`.
*   **Zod Request Body:**
    ```ts
    const DeliverSchema = z.object({
      books: z
        .array(
          z.object({
            slug: z.string().min(1).max(200),
            title: z.string().min(1).max(300),
            author: z.string().min(1).max(200),
            epubUrl: z.string().url().startsWith("[https://standardebooks.org/ebooks/](https://standardebooks.org/ebooks/)")
          })
        )
        .min(1)
        .max(10),
      saveToDrive: z.boolean().default(false)
    });
    ```
*   **Execution Pipeline:**
    1. **Load User State & Persistent Rate Limit:** Fetch `library-state.json` from Drive. Return `400` (`KINDLE_EMAIL_MISSING`) if `kindleEmail` is unset. Count entries in `state.sent` with `sentAt` within the last 10 minutes; if `>= 15`, return `429` (`RATE_LIMITED`)—persistent across serverless cold starts with zero external Redis/KV store.
    2. **Fetch & Verify EPUB Binary:** For each book (15-second per-file timeout, descriptive `User-Agent`, `redirect: "follow"`):
       * Request `epubUrl` (ensuring `?source=download` is present).
       * If `404` or non-binary response, fetch `https://standardebooks.org/ebooks/{slug}`, scrape the compatible EPUB `href`, append `?source=download`, and re-fetch.
       * **Binary Integrity Check:** Confirm either `Content-Type` includes `application/epub+zip` **or** the first two bytes of the `Buffer` are `0x50 0x4B` (`PK`, ZIP/EPUB header). Reject HTML error/interstitial pages with `502` (`EPUB_FETCH_FAILED`).
    3. **18 MB Raw Attachment Guard:** Gmail SMTP caps total email size (including ~33% base64 encoding overhead) at 25 MB (~18 MB raw binary). If total buffered EPUB bytes exceed `18 * 1024 * 1024`, still upload to Drive if `saveToDrive === true`, then return `413` (`ATTACHMENT_TOO_LARGE`).
    4. **Send to Kindle (Nodemailer):** Email `.epub` attachment(s) named `{author} - {title}.epub` (filesystem-sanitized) to `state.kindleEmail` via `smtp.gmail.com:465`.
    5. **Upload to Google Drive (if `saveToDrive === true`):** Check for an existing non-trashed file with the same name in `/Standard Ebooks` to avoid duplicates; upload via Drive multipart upload (`application/epub+zip`).
    6. **Persist State:** Read-mutate-write `library-state.json` on Drive to record `sent[slug]` (`sentAt`, `destinations`, `driveFileId`). Return `200 OK` with `{ "delivered": [...], "state": LibraryState }`.

---

## 7. Catalog Ingestion Pipeline (Shared Parser + GitHub Actions)
1. **Shared Book-Page Parser (`scripts/lib/parse-book.ts`):** Given a Standard Ebooks book URL, fetches the HTML page, extracts `title`, `author`, `description`, `subjects`, `wordCount`, `coverUrl`, and the exact compatible `epubUrl` (`?source=download`), and computes `estimatedPages`, `readingTimeMinutes`, and `moods`.
2. **`scripts/seed-catalog.ts` (One-Time Local Backfill):** Run once locally on your laptop (`npx tsx scripts/seed-catalog.ts`), not in GitHub Actions. Paginates `/ebooks?page=1..N` to collect all ~1,540 book URLs, then calls `parse-book.ts` for each book with a polite `750ms` delay (~20 minutes total) and writes `public/data/catalog.json` to commit to `main`.
3. **`.github/workflows/sync-catalog.yml` (Nightly Sync):**
   * Declare `permissions: contents: write` at the workflow level so `git push` back to `main` does not fail with `403`.
   * Runs daily at `06:00 UTC`, fetches `https://standardebooks.org/feeds/atom/new-releases` (returns the 15 latest releases), filters to slugs not already in `public/data/catalog.json`, runs `parse-book.ts` on only those new releases (typically 0–3 pages), prepends them to `catalog.json`, and commits only if `catalog.json` changed.

---

## 8. Frontend Design & 8-Bit Interactive Experience

### Visual Design Tokens (`:root`) & Typography
*   **Palette:** `--bg-void: #120D0A`, `--wood-dark: #2A1B12`, `--wood-mid: #472E1E`, `--panel-bg: rgba(24, 17, 13, 0.92)`, `--gold-bright: #F4C44E`, `--gold-dim: #9C7828`, `--parchment: #F5EBD6`, `--parchment-muted: #B8A88A`, `--crimson-btn: #9E2A2B` (**Send to Kindle**), `--emerald-btn: #2D6A4F` (**Send + Save to Drive**).
*   **Fonts (Google Fonts):** `Press Start 2P` (display headers, HUD counters, pixel badges) + `VT323` or `JetBrains Mono` (`tabular-nums` for page counts, reading time estimates, and descriptions).

### Living 8-Bit Bookcase & Multi-Directional Ladder Zoom
*   **Ambient Background Layer (`z-index: 1`):** Full-viewport pixel-art bookcase filled with varied non-descript hardcover spines, gold bands, flickering candle sconces, slowly drifting pixel dust motes, and an idle blinking library cat.
*   **8-Direction Ladder Zoom:** Every search or filter jump selects a random vector from 8 directions (left, right, up, down, and all 4 diagonals), panning the tiled bookcase smoothly with directional motion-blur streaks.
*   **Proportional Spine Illumination:** When a search lands, random background spines illuminate in warm gold (`box-shadow` glow) proportional to result set size (~4–6 glowing spines for narrow author queries like `"Hemingway"`, ~18–28 glowing spines for broad genre or mood searches).

### Screen Flow & Interactive Controls
1. **Top HUD Bar:** Displays **ALEXANDRIA**, **`⚙ KINDLE / DRIVE`** settings trigger, and **`♪ AUDIO: ON/OFF`** toggle.
2. **Step 1 — Invite-Only Sign-In Card:** Floating pixel card with **"Continue with Google"**. Unlisted accounts see a clean `403 Invite Only` screen.
3. **Step 2 — Compact Tabbed Taste Picker:** Fixed-height 3-tab panel (**`1. Broad`**, **`2. Genres`**, **`3. Moods`**) with live selection counters so **`ENTER THE LIBRARY →`** remains pinned cleanly at the bottom without layout shift. Saves tastes to Google Drive via `PATCH /api/v1/state`.
4. **Step 3 — Collapsible Search Console & Shelf-Emerging Cards:**
   *   Full search panel supports live text search (title, author, genre, mood) plus quick-jump chips and a **`✨ SURPRISE ME`** button.
   *   Executing a search collapses the panel into a slim single-line pill bar (`Showing X books for '...' — [🔍 SEARCH AGAIN] [✨ SURPRISE ME]`) so the illuminated background spines remain clearly visible behind the cards.
   *   Book cards emerge fluidly from the shelves with staggered transitions (`translateY` + `scale` + `opacity`) and recess back into the shelves when clicking **`SEARCH AGAIN`**.
   *   Each card displays `2:3` cover art, title, author, **estimated page count** (`~285 pages`), **estimated reading time** (`5h 14m`), TBR bookmark toggle, and client-side **`Sort: Length / A–Z`** controls.
   *   Clicking any card opens the expanded **Book Detail Modal** with full synopsis, **Send to Kindle**, and **Send + Save to Drive** buttons.
5. **Step 4 — "Surprise Me" Left-Hinged 3D Tome Reveal & Web Audio:**
   *   Filters to unread books matching the user's saved tastes on the shorter end of reading length (under ~4–5 hours).
   *   Triggers a ladder zoom, plays a synthesized 8-bit Web Audio chiptune fanfare (ducking the gentle Dorian study-room background music loop), spawns sparkles, levitates a gold-ribbed hardcover tome whose front cover swings open from right to left (`rotateY(-155deg)`), unleashes a bright light burst, and opens the expanded book modal. Include a tap-anywhere **`Skip`** control and honor `prefers-reduced-motion`.
6. **First-Run / Settings Modal (`⚙ KINDLE / DRIVE`):** Lets users save/edit their `@kindle.com` address, copy the central relay sender email (`SMTP_USER`) with one tap to whitelist in Amazon's *Approved Personal Document E-mail List*, and view Google Drive sync status.

---

## 9. Phased Build Order for Antigravity
1. **Phase 1 (Catalog & Data):** Scaffold Next.js App Router + TypeScript + Tailwind, configure `next.config.ts`, build `scripts/lib/parse-book.ts`, `scripts/seed-catalog.ts`, and `.github/workflows/sync-catalog.yml`, and verify the parser against 5 live Standard Ebooks pages before running the full local backfill.
2. **Phase 2 (Auth & Drive State):** Wire `next-auth@beta` Google OAuth (`AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`) with `ALLOWED_EMAILS` gate, `refresh_token` preservation, and duplicate-safe `/api/v1/state` (`GET` + `PATCH`).
3. **Phase 3 (Delivery Engine):** Implement Node.js-pinned `/api/v1/deliver` (`maxDuration = 60`) with Zod validation, Drive-backed rate limiting, `?source=download` + `PK` magic-byte verification, 18 MB size guard, Nodemailer Gmail SMTP delivery, and Google Drive EPUB upload.
4. **Phase 4 (8-Bit Frontend & Audio):** Build the living pixel bookcase, 8-direction ladder zoom, proportional spine illumination, tabbed taste picker, collapsible search bar, staggered shelf-emerging book cards, Web Audio study music + fanfare synthesizer, left-hinged 3D tome reveal, and Kindle/Drive settings modal.