# Master Build Specification: Alexandria

## 1. Project Overview & Core Value
**Alexandria** is an invite-only, 8-bit RPG-themed Progressive Web App (PWA) for personal and close-friend use that turns Standard Ebooks' public-domain catalog into a tactile, animated private library. Users authenticate via an invite-only Google OAuth allowlist, configure their personal reading tastes, `@kindle.com` delivery address, and preferred Google Drive destination folder, browse/filter/sort/shuffle a static 1,552+ book catalog with zero database latency, and push any title with one tap to their **Kindle (`@kindle.com`)**, **Google Drive only**, or **both simultaneously** (for direct import into Gemini Notebook or Google Play Books).

---

## 2. Architecture & Package Pinning
*   **Frontend & Serverless Runtime:** Next.js 16 (App Router, React 19, TypeScript, Tailwind CSS v4) deployed on **Vercel**.
*   **Exact Auth Package:** `next-auth@5.0.0-beta.32` (Auth.js v5). Do **not** install `next-auth@latest` (which pulls v4 and breaks App Router handlers).
*   **Validation & Mailer:** `zod@4` for API request validation; `nodemailer@8` for Gmail SMTP delivery.
*   **Zero Central Database:** Public catalog metadata is pre-compiled into `public/data/catalog.json` (fetched at runtime on the client—never statically ES-imported into a client bundle). All per-user preferences, taste profiles, custom Drive folder selection, TBR lists, and sent histories live inside each user's own Google Drive (`/Standard Ebooks/library-state.json`).
*   **Auth & Invite Gate:** Auth.js v5 with Google Provider using encrypted JWT sessions (`trustHost: true`). Separates authentication (`401` unauthenticated) from authorization (`403` email not in `ALLOWED_EMAILS`).
*   **Delivery Pipeline:** Authenticated Node.js serverless route (`/api/v1/deliver`) fetches the compatible `.epub` from `standardebooks.org`, verifies binary EPUB/ZIP integrity, delivers to **Kindle** (via Nodemailer + Gmail SMTP), **Google Drive** (into the user's chosen folder or default `/Standard Ebooks`), or **both**, and updates `library-state.json` via conflict-safe read-mutate-write.
*   **Cover Image Proxy:** `/api/v1/cover` validates and proxies Standard Ebooks cover images with immutable edge caching.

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

## 4. Next.js, Image Configuration & PWA Assets
*   **`next.config.ts`:** Sets `images.unoptimized: true` (so 1,500+ remote covers do not exhaust Vercel Hobby's image optimization quota) and allows `standardebooks.org` under `images.remotePatterns`.
*   **Client Cover Proxy:** Book cards and modals load covers via `/api/v1/cover?url=...`, which streams the image from `standardebooks.org/images/covers/` with `Cache-Control: public, max-age=31536000, s-maxage=31536000, immutable` (Standard Ebooks cover paths contain a 40-char content SHA).
*   **Client Catalog Loading:** Loads `/data/catalog.json` via client-side `fetch("/data/catalog.json")` inside `CatalogProvider`—never `import catalog from "@/public/data/catalog.json"`.
*   **PWA & 8-Bit Glowing Tome Branding:**
    *   `public/manifest.json`: Standalone PWA manifest (`theme_color` / `background_color`: `#120D0A`) with `192×192` and `512×512` icons (`any` and `maskable`).
    *   Icon files: `src/app/icon.png`, `src/app/apple-icon.png`, `public/icon-192.png`, `public/icon-512.png`, and `public/apple-touch-icon.png`, wired via `src/app/layout.tsx` metadata.

---

## 5. Data Models & Schemas

### A. Static Catalog (`public/data/catalog.json`)
Generated locally by `scripts/seed-catalog.ts` (1,552 books in initial backfill) and updated nightly by `.github/workflows/sync-catalog.yml`.
```json
{
  "updatedAt": "2026-12-11T18:54:23.432Z",
  "count": 1552,
  "books": [
    {
      "slug": "lord-dunsany/the-king-of-elflands-daughter",
      "title": "The King of Elfland's Daughter",
      "author": "Lord Dunsany",
      "description": "Short summary extracted from the individual book page.",
      "subjects": ["Fantasy", "Fiction"],
      "moods": ["Mythic & Enchanted", "Dark & Atmospheric"],
      "wordCount": 78400,
      "estimatedPages": 285,
      "readingTimeMinutes": 314,
      "coverUrl": "https://standardebooks.org/images/covers/lord-dunsany_the-king-of-elflands-daughter/sha/cover.jpg",
      "epubUrl": "https://standardebooks.org/ebooks/lord-dunsany/the-king-of-elflands-daughter/downloads/lord-dunsany_the-king-of-elflands-daughter.epub?source=download",
      "publishedAt": "2023-05-14"
    }
  ]
}
```
*   **Exact EPUB URL Rule:** Never synthesize `epubUrl` by joining `slug` with hyphens. Standard Ebooks joins author and title with underscores, appends translator slugs on translated works, and requires `?source=download` to return the binary file instead of an HTML interstitial. Always store the exact compatible EPUB `href` scraped from the book's page, normalized to include `?source=download`.
*   **Derived Catalog Metrics (Computed at Build Time):**
    *   `estimatedPages`: `Math.max(1, Math.round(wordCount / 275))`
    *   `readingTimeMinutes`: `Math.max(1, Math.round(wordCount / 250))`
    *   `moods`: Mapped deterministically from `subjects` + `description` keywords into 12 curated buckets (`CATALOG_MOODS`): `Swashbuckling`, `Dark & Atmospheric`, `Sleuth & Suspense`, `Whimsical & Cozy`, `Sharp & Satirical`, `Romantic & Heartfelt`, `Mind-Bending`, `Mythic & Enchanted`, `Epic History`, `Wanderlust & Discovery`, `Lyrical & Poetic`, `Philosophical & Reflective`.

### B. Per-User State (`library-state.json` in Google Drive `/Standard Ebooks`)
```json
{
  "kindleEmail": "user@kindle.com",
  "senderWhitelisted": true,
  "driveFolderId": "1xYzAbCdEfGhIjKlMnOpQrStUv",
  "driveFolderName": "My Ebooks",
  "tastes": {
    "broad": ["Fiction", "Nonfiction"],
    "genres": ["Fantasy", "Mystery", "Adventure"],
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
*   `driveFolderId` and `driveFolderName` are optional; when omitted, EPUB uploads default to the `/Standard Ebooks` folder where `library-state.json` resides.

---

## 6. Backend & API Specification

### Auth & Token Lifecycle (`src/auth.ts`)
*   Request scopes: `openid email profile https://www.googleapis.com/auth/drive` (full `drive` scope enables browsing and selecting any existing Google Drive folder via the in-app folder picker) with `access_type: "offline"`, `prompt: "consent"`, and `response_type: "code"`.
*   In the `jwt` callback:
    *   On initial sign-in (`account`), persist `accessToken`, `expiresAt` (`account.expires_at`), and `refreshToken` (`account.refresh_token ?? token.refreshToken`).
    *   On subsequent requests within 60 seconds of expiry (`Date.now() >= token.expiresAt * 1000 - 60_000`), POST to `https://oauth2.googleapis.com/token` using `token.refreshToken`. Preserve `refreshed.refresh_token ?? token.refreshToken`. If refresh fails, set `session.error = "RefreshTokenError"` so the UI prompts re-sign-in.
*   Never expose raw OAuth `accessToken` or `refreshToken` to the client session.
*   **Google Cloud OAuth Mode:** Keep the OAuth consent screen in **Testing** mode and add all friends' Gmail addresses under **Test Users**. (Refresh tokens expire every 7 days in Testing mode; `prompt: "consent"` ensures a clean weekly re-auth.)

### Standard Error Envelope (`src/lib/api-error.ts`)
All `/api/v1/*` routes validate inputs with **Zod** and return:
```ts
{
  "error": {
    "code":
      | "UNAUTHORIZED"
      | "FORBIDDEN"
      | "VALIDATION_ERROR"
      | "KINDLE_EMAIL_MISSING"
      | "EPUB_FETCH_FAILED"
      | "ATTACHMENT_TOO_LARGE"
      | "DRIVE_SYNC_FAILED"
      | "DRIVE_SCOPE_REQUIRED"
      | "MAIL_DELIVERY_FAILED"
      | "RATE_LIMITED",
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
    3. Loaded once via `LibraryStateProvider` with deduplication so React Strict Mode double-mounts do not race to create duplicate folders.
*   **Response (`200 OK`):** `{ "state": LibraryState, "senderAddress": process.env.SMTP_USER }`.

### Endpoint 2: `PATCH /api/v1/state`
*   **Runtime:** `export const runtime = "nodejs"`
*   **Auth / Authz:** Valid session + email in `ALLOWED_EMAILS`.
*   **Zod Request Body (`PatchStateSchema`):**
    ```ts
    const PatchStateSchema = z.object({
      kindleEmail: z
        .string()
        .trim()
        .refine(
          (v) =>
            v === "" ||
            (z.string().email().safeParse(v).success &&
              v.toLowerCase().endsWith("@kindle.com")),
          { message: "Must be a valid @kindle.com address or empty" }
        )
        .optional(),
      senderWhitelisted: z.boolean().optional(),
      driveFolderId: z.string().trim().max(200).optional(),
      driveFolderName: z.string().trim().max(255).optional(),
      tastes: z
        .object({
          broad: z.array(z.string().min(1).max(100)).max(10),
          genres: z.array(z.string().min(1).max(100)).max(20),
          moods: z.array(z.string().min(1).max(100)).max(20),
        })
        .optional(),
      tbrAction: z
        .object({
          slug: z.string().min(1).max(200),
          action: z.enum(["add", "remove"]),
        })
        .optional(),
    });
    ```
*   **Behavior:** Conflict-safe **read-mutate-write** directly against the user's `library-state.json` on Drive. Returns `200 OK` with `{ "state": LibraryState }`.

### Endpoint 3: `POST /api/v1/deliver`
*   **Runtime & Timeout:** `export const runtime = "nodejs"` and `export const maxDuration = 60`.
*   **Auth / Authz:** Valid session + email in `ALLOWED_EMAILS`.
*   **Zod Request Body (`DeliverSchema`):**
    ```ts
    const DeliverSchema = z
      .object({
        books: z
          .array(
            z.object({
              slug: z.string().min(1).max(200),
              title: z.string().min(1).max(300),
              author: z.string().min(1).max(200),
              epubUrl: z
                .string()
                .url()
                .startsWith("https://standardebooks.org/ebooks/"),
            })
          )
          .min(1)
          .max(10),
        sendToKindle: z.boolean().default(true),
        saveToDrive: z.boolean().default(false),
      })
      .refine((data) => data.sendToKindle || data.saveToDrive, {
        message: "Select at least one delivery destination (Kindle or Google Drive).",
      });
    ```
*   **Execution Pipeline:**
    1. **Load User State & Persistent Rate Limit:** Fetch `library-state.json` from Drive. If `sendToKindle === true` and `kindleEmail` is unset, return `400` (`KINDLE_EMAIL_MISSING`). Drive-only deliveries (`sendToKindle: false, saveToDrive: true`) succeed without a configured `@kindle.com` address. Count entries in `state.sent` with `sentAt` within the last 10 minutes; if `>= 15`, return `429` (`RATE_LIMITED`).
    2. **Fetch & Verify EPUB Binary:** For each book (15-second per-file timeout, descriptive `User-Agent`, `redirect: "follow"`):
       * Request `epubUrl` (ensuring `?source=download` is present).
       * If `404` or non-binary response, scrape `https://standardebooks.org/ebooks/{slug}` for the compatible EPUB `href`, append `?source=download`, and re-fetch.
       * **Binary Integrity Check:** Confirm `Content-Type` includes `application/epub+zip` or the first two bytes are `0x50 0x4B` (`PK`). Reject HTML error/interstitial pages with `502` (`EPUB_FETCH_FAILED`).
    3. **18 MB Raw Attachment Guard (Kindle only):** If `sendToKindle === true` and total buffered EPUB bytes exceed `18 * 1024 * 1024`, still upload to Drive if `saveToDrive === true`, then return `413` (`ATTACHMENT_TOO_LARGE`).
    4. **Send to Kindle (if `sendToKindle === true`):** Email `.epub` attachment(s) named `{author} - {title}.epub` (filesystem-sanitized) to `state.kindleEmail` via `smtp.gmail.com:465`.
    5. **Upload to Google Drive (if `saveToDrive === true`):** Upload into `state.driveFolderId` (falling back to the default `/Standard Ebooks` folder). Checks for an existing non-trashed file with the same name to avoid duplicates; uploads via Drive multipart upload (`application/epub+zip`).
    6. **Persist State:** Read-mutate-write `library-state.json` on Drive to record `sent[slug]` (`sentAt`, `destinations`, `driveFileId`). Return `200 OK` with `{ "delivered": [...], "state": LibraryState }`.

### Endpoint 4: `GET` & `POST /api/v1/drive/folders`
*   **Runtime:** `export const runtime = "nodejs"`
*   **Auth / Authz:** Valid session + email in `ALLOWED_EMAILS`.
*   **`GET /api/v1/drive/folders?parentId=root`:** Lists non-trashed subfolders inside `parentId` (sorted by `name asc`, up to 100) for the in-app Drive folder picker. Returns `403` (`DRIVE_SCOPE_REQUIRED`) if the user's token predates the `drive` scope upgrade.
*   **`POST /api/v1/drive/folders`:** Validates `{ name, parentId? }` with Zod and creates a new folder inside the selected parent in the user's Google Drive.

### Endpoint 5: `GET /api/v1/cover`
*   **Runtime:** `export const runtime = "nodejs"`
*   **Behavior:** Validates `url` starts with `https://standardebooks.org/images/covers/` and ends with `.jpg`/`.jpeg`/`.png`/`.webp`, fetches upstream, and returns the image with `Cache-Control: public, max-age=31536000, s-maxage=31536000, immutable`.

---

## 7. Catalog Ingestion Pipeline (Shared Parser + GitHub Actions)
1. **Shared Book-Page Parser (`scripts/lib/parse-book.ts`):** Given a Standard Ebooks book URL, fetches the HTML page, extracts `title`, `author`, `description`, `subjects`, `wordCount`, `coverUrl`, and the exact compatible `epubUrl` (`?source=download`), and computes `estimatedPages`, `readingTimeMinutes`, and `moods`.
2. **`scripts/seed-catalog.ts` (One-Time Local Backfill):** Run locally (`npm run catalog:seed`). Paginates `/ebooks?page=1..N` to collect all catalog URLs, parses each book with a polite `750ms` delay, and writes `public/data/catalog.json` (1,552 books).
3. **`scripts/sync-catalog.ts` & `.github/workflows/sync-catalog.yml` (Nightly Sync):**
   * Declares `permissions: contents: write` at the workflow level.
   * Runs daily at `06:00 UTC`, fetches `https://standardebooks.org/feeds/atom/new-releases`, filters to slugs not already in `public/data/catalog.json`, parses only new releases, prepends them to `catalog.json`, and commits/pushes to `main` only if `catalog.json` changed.

---

## 8. Frontend Design & 8-Bit Interactive Experience

### Visual Design Tokens (`:root`) & Typography
*   **Palette:** `--bg-void: #120D0A`, `--wood-dark: #2A1B12`, `--wood-mid: #472E1E`, `--panel-bg: rgba(24, 17, 13, 0.92)`, `--gold-bright: #F4C44E`, `--gold-dim: #9C7828`, `--parchment: #F5EBD6`, `--parchment-muted: #B8A88A`, `--crimson-btn: #9E2A2B` (**Send to Kindle**), `--emerald-btn: #2D6A4F` (**Save to Drive** / **Send + Save to Drive**).
*   **Fonts (Google Fonts):** `Press Start 2P` (display headers, HUD counters, pixel badges) + `JetBrains Mono` (`tabular-nums` for page counts, reading time estimates, and descriptions).

### Living 8-Bit Bookcase & Multi-Directional Ladder Zoom (`LivingBookcase.tsx`)
*   **Ambient Background Layer (`z-index: 1`):** Full-viewport pixel-art bookcase filled with varied hardcover spines, gold bands, flickering candle sconces, drifting pixel dust motes, and an idle blinking library cat.
*   **8-Direction Ladder Zoom:** Every search selects a random vector from 8 directions, panning the tiled bookcase smoothly with directional motion-blur streaks.
*   **Proportional Spine Illumination:** When a search lands, background spines illuminate in warm gold proportional to result set size.

### Screen Flow & Interactive Controls
1. **Top HUD Bar (`TopHud.tsx`):** Displays **ALEXANDRIA**, **`⚙ KINDLE / DRIVE`** settings trigger, and **`♪ AUDIO: ON/OFF`** toggle.
2. **Invite-Only Sign-In Card (`AuthGateCard.tsx`):** Floating pixel card with **"Continue with Google"**. Unlisted accounts see a clean `403 Invite Only` screen; expired refresh tokens prompt re-authentication.
3. **Compact Tabbed Taste Picker (`TastePicker.tsx`):** Fixed-height 3-tab panel (**`1. Broad`**, **`2. Genres`**, **`3. Moods`**) with live selection counters and pinned **`ENTER THE LIBRARY →`** CTA. Saves tastes to Google Drive via `PATCH /api/v1/state`.
4. **Collapsible Search Console, Multi-Select Filters, Sorting & Shuffle (`LibraryConsole.tsx`, `catalog-utils.ts`):**
   *   **Search & Personal Shelves:** Text search box (title, author, genre, mood), **`✨ SURPRISE ME`**, **`★ TBR`**, and **`✓ SENT`** buttons.
   *   **Multi-Select Genre & Mood Chips:** Displays all 17 catalog genres and all 12 moods (user's saved tastes listed first). Clicking any genre or mood toggles it on/off so multiple genres, multiple moods, and a text query can be combined before running a search.
   *   **`Match: ANY / ALL` Toggle & Live Count:** Compact `ANY / ALL` toggle (defaults to `ANY`) controls whether selected genres/moods match *any* selected tag (OR) or *all* selected tags (AND). The **`SEARCH`** button shows a live match count preview (e.g., `SEARCH (84)`), alongside a **`Clear`** link to reset filters.
   *   **Collapsed Results Bar:** Executing a search collapses the console into a slim pill bar (`Showing X books for '...'`), keeping illuminated background spines visible behind the staggered shelf-emerging cards (48 per page with `LOAD MORE`). Clicking **`🔍 SEARCH AGAIN`** recesses the cards and preserves previous filter selections so users can refine them without starting over.
   *   **Expanded Sorting & On-Demand Shuffle:**
       *   `Length (Shortest)` / `Length (Longest)`
       *   `Title (A–Z)` / `Title (Z–A)`
       *   `Author (A–Z)` / `Author (Z–A)` — sorted by **primary author's last name** (`getAuthorSortKey`), handling comma-separated co-authors, generational suffixes (`Jr.`, `III`), and surname particles (`Du Bois`, `van Dyke`, `de la Mare`), with title A–Z as tie-breaker.
       *   `Random (Shuffled)` + dedicated **`🔀 SHUFFLE`** button using a deterministic seeded Fisher–Yates shuffle so results stay stable across TBR toggles until re-shuffled.
   *   **Book Cards (`BookCard.tsx`):** Display `2:3` proxied cover art, title, author, estimated page count, estimated reading time, TBR bookmark toggle, and sent badge.
5. **Book Detail Modal (`BookDetailModal.tsx`):** Displays full synopsis, metadata, TBR toggle, and up to three delivery options:
   *   **Send to Kindle** (requires `@kindle.com`)
   *   **Save to Drive** (Drive-only; works without `@kindle.com`, shows active destination folder name)
   *   **Send + Save to Drive**
6. **"Surprise Me" Left-Hinged 3D Tome Reveal & Web Audio (`TomeRevealOverlay.tsx`, `audio-engine.ts`):**
   *   Selects an unread book matching saved tastes under ~5 hours (`<= 300` minutes), with graceful fallbacks.
   *   Triggers ladder zoom, single-spine spotlight, synthesized 8-bit Web Audio fanfare (ducking the Dorian study-room loop), sparkles, and a 3D left-hinged hardcover tome reveal opening into `BookDetailModal`. Supports tap-to-skip and `prefers-reduced-motion`.
7. **Settings Modal (`SettingsModal.tsx`):**
   *   Configure/clear `@kindle.com` address and copy the central relay sender address (`SMTP_USER`) with one tap to whitelist in Amazon's *Approved Personal Document E-mail List*.
   *   Interactive **Google Drive Folder Picker**: browse folders with breadcrumb navigation, create new subfolders directly in Drive, choose any folder for EPUB uploads, or reset to the default `/Standard Ebooks` folder.

---

## 9. Implementation Status & Key Files
All core phases and subsequent enhancements are implemented and deployed on `main`:
*   **Catalog & Ingestion:** `scripts/lib/parse-book.ts`, `scripts/seed-catalog.ts`, `scripts/sync-catalog.ts`, `.github/workflows/sync-catalog.yml`, `public/data/catalog.json` (1,552 books).
*   **Auth & Drive Persistence:** `src/auth.ts`, `src/lib/allowlist.ts`, `src/lib/auth-guard.ts`, `src/lib/google-token.ts`, `src/lib/drive-state.ts`, `src/app/api/v1/state/route.ts`, `src/app/api/v1/drive/folders/route.ts`.
*   **Delivery & Cover Proxy:** `src/app/api/v1/deliver/route.ts`, `src/lib/epub-fetch.ts`, `src/lib/mailer.ts`, `src/lib/drive-upload.ts`, `src/app/api/v1/cover/route.ts`.
*   **8-Bit Frontend, Filtering, Sorting & PWA:** `src/components/AlexandriaApp.tsx`, `src/components/LibraryConsole.tsx`, `src/lib/catalog-utils.ts`, `src/components/BookCard.tsx`, `src/components/BookDetailModal.tsx`, `src/components/SettingsModal.tsx`, `src/components/LivingBookcase.tsx`, `src/components/TastePicker.tsx`, `src/components/TomeRevealOverlay.tsx`, `src/lib/audio-engine.ts`, `public/manifest.json`.
