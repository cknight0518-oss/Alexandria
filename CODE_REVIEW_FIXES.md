# Alexandria: Recommended Fixes

Source: code review of branch `claude/zealous-fermi-ytizaq` at commit `b43dab2` (Next.js 16.5.1). At review time, `tsc --noEmit` and `next build` both passed. The project has no tests and no working lint setup.

Line numbers refer to that commit and may have moved since.

## Ground rules

- Read `AGENTS.md` first. This is Next.js 16, so check `node_modules/next/dist/docs/` before relying on any Next API from memory.
- **Out of scope:** the Google OAuth scope (`https://www.googleapis.com/auth/drive` in `src/auth.ts:18`) and any Drive changes already planned separately. Where an item below touches Drive code, coordinate with those changes rather than overwriting them.
- `library-state.json` lives in users' Google Drives and is `schemaVersion: 2`. Any new field must be optional, and `normalizeLibraryState` (`src/types/state.ts`) must handle it being missing or malformed. Don't rename or remove existing fields.
- One logical fix per commit. Don't mix the refactors in Part 2 with the bug fixes in Part 1.
- Don't change the UI's look or animations unless an item asks for it.
- Before each commit, run `npx tsc --noEmit` and `npx next build`. Once Part 3 is in place, also run lint and tests.

---

## Part 1: Bugs (fix first, in this order)

### 1.1 The library-state conflict check never raises a conflict

**File:** `src/lib/drive-state.ts:546-584` (`mutateLibraryState`)

**Problem:** The loop runs twice. On the second pass, `attempt === 0` (line 562) is false, so the mismatch check is skipped and the write goes ahead. The `409` at line 581 can never be thrown. Separately, the `modifiedTime` check happens before the write, so two writes landing close together can still overwrite each other. The doc comment claims more protection than the code gives.

**Fix:**
1. Rewrite the loop so every attempt that finds a mismatch retries (`continue`), with up to 3 attempts. Throw `DriveApiError(..., 409)` once attempts run out.
2. Update the doc comment. It reduces the race window but does not remove it; say so.
3. Add `"CONFLICT"` to `ApiErrorCode` in `src/lib/api-error.ts`.
4. In `handleDriveError` (`src/app/api/v1/state/route.ts:18`) and the deliver route's state-write catch, map `DriveApiError` with status 409 to `apiError(409, "CONFLICT", "Your library was updated elsewhere. Please try again.")` instead of a generic 502.

**Done when:** a unit test with mocked `fetch` shows that a `modifiedTime` mismatch on every attempt produces a 409, and a mismatch on the first attempt only produces exactly one write.

### 1.2 Drive save can store an HTML error page as an image

**File:** `src/app/api/v2/drive/save/route.ts:111-131`

**Problem:** If the request includes `mimeType`, it replaces the upstream `Content-Type`, and the upstream type is never checked. That skips the `text/html` guard. `ArtworkDetailModal.tsx:149` always sends `mimeType: "image/jpeg"`, so a museum "blocked" page gets saved to Drive as a `.jpg`. That is exactly the case the guard was written for.

**Fix:**
1. Always read the upstream `Content-Type`. Reject `text/html` (and `application/xhtml+xml`) no matter what the client sent.
2. Use the client's `mimeType` only as a fallback, when the upstream type is missing or is `application/octet-stream`.
3. Check magic bytes for the declared type. JPEG starts with `FF D8 FF`, PNG with `89 50 4E 47`, PDF with `%PDF-`. MP3 starts with `ID3` or a frame sync byte `FF` followed by `0xE0` masked bits. On a mismatch, return a 422.
4. Add a size cap (suggested: `MAX_SAVE_BYTES = 150 * 1024 * 1024`). Reject early if `content-length` is over the cap. While reading the body, stream it and stop once the cap is passed, rather than calling `arrayBuffer()` on an unbounded response (line 125).

**Done when:** tests cover an upstream that returns `text/html` with `mimeType: "image/jpeg"` (rejected), a valid JPEG (accepted), and an oversized `content-length` (rejected before download).

### 1.3 The oversized-delivery fallback reports success after a failure

**File:** `src/app/api/v1/deliver/route.ts:178-224`

**Problem:** When the EPUBs are too big to email and `saveToDrive` is on, the route uploads them to Drive instead. If that upload throws, the catch block (line ~204) only logs the error. The 413 response still says "Saved to your Google Drive … instead." Even when the upload works, the client never gets the updated state.

**Fix:**
1. Track whether the fallback upload actually succeeded (`let fallbackSaved = false`).
2. Choose the 413 message based on that flag. If it failed, say the files were too large to email and that saving to Drive also failed.
3. When the fallback succeeded, include the updated state in the response so the client can call `onStateUpdated`. Either add an optional `state` to the error body, or return a 200 with a `partial: true` / `kindleSkipped: "too_large"` flag. Pick one, and update the deliver call sites (see 2.3) to handle it.

### 1.4 Drive "duplicate-safe" upload matches by filename only

**File:** `src/lib/drive-upload.ts:37-72`

**Problem:** If any file in the folder has the same name, its ID is returned and nothing is uploaded (line 71). Two different works whose sanitized filenames match will silently point to the first file.

**Fix:**
1. Add a required `sourceId` parameter to `uploadFileToDrive` (the book slug, artwork ID, recording ID, and so on).
2. On upload, set `appProperties: { alexandriaSourceId: sourceId }` in the file metadata.
3. Look up existing files by appProperty: `appProperties has { key='alexandriaSourceId' and value='<escaped>' } and '<folder>' in parents and trashed = false`. Check this query syntax against the Drive v3 search docs (https://developers.google.com/drive/api/guides/search-files) before relying on it.
4. For files uploaded before this change, which have no appProperties: fall back to a name match only when the matching file has no `alexandriaSourceId`. Request `appProperties` in `fields` so you can tell.
5. Pass `sourceId` from every caller (`deliver/route.ts`, `drive/save/route.ts`).

### 1.5 Art search with only a medium filter returns few or no results

**File:** `src/app/api/v2/art/search/route.ts`

**Problem:** With no search text, the Art Institute of Chicago query defaults to `"painting"` (line 152). Results are then filtered by medium, so Sculpture, Photography, and Drawings & Prints mostly come back empty from that museum. `hasNext` (line 258) uses thresholds (15 and 10) that don't match the page sizes (20 and 25), and it is computed after filtering.

**Fix:**
1. When `q` is empty and `medium` is set, query the Art Institute with a medium term (`"sculpture"`, `"photograph"`, `"print"`, `"painting"`). Better, if their API supports it, filter on `artwork_type_title` server-side. Check https://api.artic.edu/docs/ for the supported filter syntax before using it.
2. Have `searchCma` and `searchAic` also return the unfiltered upstream count. Set `hasNext` to `cmaRaw === 20 || aicRaw === 25`.

### 1.6 LibriVox search discards relevance order

**File:** `src/app/api/v2/literature/librivox/route.ts:181`

**Problem:** After merging title matches and then author matches, results are sorted by ID, newest first, so a better match can end up below an unrelated newer book.

**Fix:** For `q` searches, keep the merged order (title matches first, then author matches). Sort by ID only for the default browse (no `q` and no `id`), if at all.

### 1.7 `npm run lint` is broken

**File:** `package.json:9`

**Problem:** `"lint": "next lint"` doesn't work, because Next 16 removed `next lint` (see `node_modules/next/dist/docs/app/guides/upgrading/version-16.md`, lines 1096-1098). The repo also has no ESLint config, so the existing `eslint-disable` comments do nothing.

**Fix:** Follow the version-16 migration doc. Either run `npx @next/codemod@canary next-lint-to-eslint-cli .`, or add `eslint` and `eslint-config-next@16` with an `eslint.config.mjs` flat config and set `"lint": "eslint ."`. Then fix the reported errors, or explicitly justify any you suppress. Pay particular attention to `react-hooks/exhaustive-deps` at `LibraryConsole.tsx:141` and `CatHallwayCutscene.tsx:494`.

---

## Part 2: Design and maintainability

### 2.1 Cut the number of Drive calls on every request

**File:** `src/lib/drive-state.ts:440` (`readLibraryState`), `:266` (`resolveWingDriveFolder`)

**Problem:** Every state read makes 3-5 Drive calls in sequence. A PATCH does a read, a `modifiedTime` check, and a write. A delivery does all of that twice. A plain GET also *creates* the `/Alexandria` folder if it's missing (line 444), even for legacy users whose state lives in `/Standard Ebooks`.

**Fix:**
1. Split `findOrCreateAlexandriaRoot` into a `find` step and a `create` step. In `readLibraryState`, look in this order: find the root without creating it, then the state file in the root, then the legacy folder and its state file, and only if none of those exist, create the root and the state file.
2. Add a module-level cache in `drive-state.ts`: `Map<email, { fileId, folderId, cachedAt }>` with a TTL of about 10 minutes. Use the cached `fileId` directly. If Drive returns 404 for it, invalidate the entry and resolve again. This needs the user's email passed into `readLibraryState` and `mutateLibraryState` (it's on `auth.user.email`).
3. In `mutateLibraryState`, reuse the handle from the read instead of calling `readLibraryState` again from scratch where possible.

### 2.2 Consolidate the Drive helpers

**Problem:** The "list with query, order by createdTime asc, take the first" pattern is written out 5 times in `drive-state.ts`. `escapeDriveQueryLiteral` is defined three times (`drive-state.ts:45`, `drive-upload.ts:16`, `drive/folders/route.ts:25`). `drive-upload.ts` and `drive/folders/route.ts` call `fetch` directly instead of going through `driveFetch`.

**Fix:** Create `src/lib/drive-client.ts` exporting `driveFetch`, `escapeDriveQueryLiteral`, `driveFindFirst(accessToken, query, fields)`, and `DriveApiError`. Point all Drive code at it. This should not change any behavior.

### 2.3 One client-side helper for delivery

**Problem:** The `POST /api/v1/deliver` call and its error parsing are copied into `BookDetailModal.tsx:~130`, `DeepStacksShelf.tsx:~279`, and `ConservatoryConsole.tsx:~415`. The copies have already drifted: only `DeepStacksShelf` sends `fallbackEpubUrl`.

**Fix:** Add `src/lib/client/deliver.ts`, exporting something like:

```ts
deliverItems(input: DeliverInput): Promise<
  | { ok: true; data: DeliverResponse }
  | { ok: false; code?: ApiErrorCode; message: string; state?: LibraryState }
>
```

Use it at all three call sites. Always send `fallbackEpubUrl` when the item has one. Handle the 413 partial-success case from item 1.3 here, in one place.

### 2.4 Fix names that no longer match behavior

- `fetchVerifiedEpub` (`src/lib/epub-fetch.ts`) also fetches Mutopia PDFs. Rename it to `fetchVerifiedDocument`, or split it into `fetchVerifiedEpub` and `fetchMutopiaPdf`. Its doc comment sits above `isValidPdfBinary` (line 206); move it.
- `EPUB_FETCH_FAILED` is used for music, art, LibriVox, and Gutenberg search failures. Add `UPSTREAM_FETCH_FAILED` and use it everywhere except actual EPUB downloads.
- The mailer (`src/lib/mailer.ts`) says "from Standard Ebooks" and "N Standard Ebooks" for every source. Make the text neutral ("Delivered via Alexandria"), or base it on the source.
- The rate limit (`deliver/route.ts:31`) counts the most recent `sentAt` per slug, so re-sending the same book never adds to the count, and sheet-music PDFs count as "books." If the limit is meant to protect the SMTP account, record each send instead: add an optional `deliveryLog: string[]` of ISO timestamps to the state, trim it to the window on each write, and normalize it in `normalizeLibraryState`. Change the message from "15 books" to "15 deliveries."

### 2.5 Stop out-of-order state responses overwriting newer state

**File:** `src/components/LibraryStateProvider.tsx:150`

**Problem:** `patchState` doesn't serialize requests. Quick taps can return out of order, and the UI ends up showing older state.

**Fix:** Use the existing `rev` field. Keep the current `rev` in a ref, and in `patchState` and `applyState` apply incoming state only if `incoming.rev >= currentRev`. Optionally also queue PATCHes through a single promise chain so the server sees them in order.

### 2.6 Load static JSON in one shared way

**Problem:** `CatalogProvider`, `GalleryConsole`, `ConservatoryConsole`, and `chiptune/page.tsx` each implement their own fetch-once cache. `GrandSearchConsole.tsx:87-90` fetches `art-highlights.json` and `mutopia-catalog.json` again without one. Together these files are about 5.8 MB.

**Fix:** Add `src/lib/client/static-data.ts` with a generic `loadStaticJsonOnce<T>(path)`: a module-level cache plus de-duplication of in-flight requests. Replace all the per-file copies with it. Moving search to the server is a possible later step and is out of scope here.

### 2.7 Break up the largest components (lower priority; do after Part 1)

- `AlexandriaWorkspace` in `src/components/AlexandriaApp.tsx` has about 25 `useState` calls. Extract:
  - `useWingTransition()`: the `handleChangeWing` timing logic and `lobbyTransition` state.
  - `useSurpriseChoreography()`: the near-identical art and music surprise handlers (the inline `onStartArtSurprise` and `onStartMusicSurprise`) plus `handleSurpriseMe`.
  - The library cat button and its state, as its own component.
- `TastePicker`, `ArtTastePicker`, and `MusicTastePicker` are near-duplicates. Make one generic `TastePicker` driven by a config of tabs and option lists.
- `ConservatoryConsole.tsx`, `src/app/chiptune/page.tsx`, and `src/lib/chiptune-synth.ts` are each over 1,100 lines. Split them by responsibility (data loading, playback, presentation) only when you next need to change them. Don't refactor them for their own sake.

---

## Part 3: Tests

There are none. Add `vitest` as a dev dependency with a `"test": "vitest run"` script. Start with pure and server logic:

- `normalizeLibraryState`: malformed input, missing fields, duplicates, unsafe URLs, and `rev` handling.
- `PatchStateSchema` and `DeliverSchema`: host allowlists, Kindle email rule, size limits.
- `mutateLibraryState` with mocked `fetch`: the item 1.1 cases.
- `epub-fetch.ts`: `isValidEpubBinary`, `extractMetaRefreshEpubUrl` (it must reject other origins), `extractCompatibleEpubHref`, `sanitizeEpubFilename`.
- Drive save route: the item 1.2 cases.
- Deliver route: the item 1.3 oversized-fallback success and failure messages.

---

## Part 4: Minor

- **Token refresh isn't saved to the session.** `src/lib/auth-guard.ts` refreshes an expired Google token on every API call but can't write it back to the session cookie, so each call repeats the refresh request. The `jwt` callback in `src/auth.ts` already refreshes whenever `/api/auth/session` is hit. Set `refetchInterval` (for example, `45 * 60` seconds) on `<SessionProvider>` (`AlexandriaApp.tsx:901`) so the cookie stays fresh.
- **The MIDI route leaks internal error text.** `src/app/api/chiptune/midi/route.ts:87` returns `err.message` to the client. Return a generic message and log the details on the server.
- **The XML entity decoder double-decodes.** `src/app/api/v2/literature/gutenberg/route.ts:183`: `&amp;lt;` becomes `<`. Decode `&amp;` last. Use `String.fromCodePoint`, and also handle hex entities (`&#x...;`).
- **The cover proxy has no streaming size cap.** `src/app/api/v1/cover/route.ts:87` reads the whole body when the upstream sends no `content-length`. Use the same streaming cap as item 1.2.
- **The Kindle email check happens too late.** In `deliver/route.ts`, check the Kindle email and the rate limit *before* `resolveWingDriveFolder`, which can create Drive folders, so a rejected request has no side effects.
