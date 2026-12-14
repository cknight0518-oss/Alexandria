# Alexandria: Recommended Fixes (Revision 2)

Source: code review of branch `claude/zealous-fermi-ytizaq` at commit `b43dab2` (Next.js 16.5.1). At review time, `tsc --noEmit` and `next build` both passed. The project has no tests and no working lint setup.

Line numbers refer to that commit and may have moved since.

## What changed from Revision 1

Revision 1 went through a second review by Antigravity. This revision includes the changes both reviewers agreed on:

- **New bugs:**
  - When Kindle delivery succeeds but the Drive upload fails, the send is never recorded (1.1).
  - The rate limit counts Drive-only saves (1.5).
  - Cleveland Museum of Art drawings are dropped from "Drawings & Prints" (1.7).
  - The Art and Music taste pickers swallow save errors (1.10).
  - The MIDI and EPUB downloads read responses with no size cap (1.3).
- **Revised fixes:**
  - The 409 handling no longer tells users to retry after a book was already emailed (1.2).
  - The Drive save size cap is lower and the MP3 check is more robust (1.3).
  - The response shape for the oversized fallback is settled (1.4).
  - The appProperties dedupe now hashes the ID, passes it through every caller, and uses one query (1.6).
  - Art search filtering moves to the museums' servers (1.7).
  - The Drive cache keeps the conflict check working and catches trashed files (2.1).
  - Request queuing is now the main fix for out-of-order state, with the `rev` check as backup (2.5).
  - The token-refresh timing fix is corrected (4.1).
  - The XML decoder works in a single pass (4.3).
- **Removed:** the claim that `fallbackEpubUrl` had "drifted" between delivery call sites. Only Gutenberg items have one.

## Ground rules

- Read `AGENTS.md` first. This is Next.js 16, so check `node_modules/next/dist/docs/` before relying on any Next API from memory.
- **Out of scope:** the Google OAuth scope (`https://www.googleapis.com/auth/drive` in `src/auth.ts:18`) and any Drive changes already planned separately. Where an item below touches Drive code, coordinate with those changes rather than overwriting them.
- `library-state.json` lives in users' Google Drives and is `schemaVersion: 2`. Any new field must be optional, and `normalizeLibraryState` (`src/types/state.ts`) must handle it being missing or malformed. Don't rename or remove existing fields.
- One logical fix per commit. Don't mix the refactors in Part 2 with the bug fixes in Part 1.
- Don't change the UI's look or animations unless an item asks for it.
- Before each commit, run `npx tsc --noEmit` and `npx next build`. Once Part 3 is in place, also run lint and tests.
- Where an item relies on an external API's behavior (Drive query syntax, museum API filters), check the linked docs before relying on it.

---

## Part 0: Shared helpers (build these first; several fixes use them)

### 0.1 Bounded response reader

**Add:** `src/lib/http.ts`, exporting `readBodyWithLimit(response: Response, maxBytes: number): Promise<Buffer>`.

**Behavior:**
1. If `content-length` is present and larger than `maxBytes`, throw before reading anything.
2. Otherwise read `response.body` chunk by chunk, keeping a running total. Once the total passes `maxBytes`, cancel the reader and throw.

Use a typed error such as `ResponseTooLargeError` so callers can map it to a 413 or 422.

**Used by:**

| Call site | Line | Suggested cap |
|---|---|---|
| `src/app/api/v2/drive/save/route.ts` | 125 | 50 MB (see 1.3) |
| `src/app/api/v1/cover/route.ts` | 87 | existing `MAX_COVER_BYTES` |
| `src/app/api/chiptune/midi/route.ts` | 57 | existing `MAX_MIDI_BYTES` |
| `src/lib/epub-fetch.ts` | 139 and 254 | 50 MB (EPUB and PDF) |

### 0.2 Error responses that can carry state

Several fixes below return an error status after some work has already succeeded, and the client needs the updated library state either way.

**Change:** extend `apiError` in `src/lib/api-error.ts` with an optional `extra?: { state?: LibraryState }` argument, merged into the top level of the body: `{ error: {...}, state }`. Add `state?: LibraryState` to `ApiErrorBody`. Status codes stay errors; the state is just added to the body.

---

## Part 1: Bugs (fix first, in this order)

### 1.1 Kindle delivery succeeds but isn't recorded when the Drive upload fails

**File:** `src/app/api/v1/deliver/route.ts:244-272`

**Problem:** With both `sendToKindle` and `saveToDrive` on, the email goes out first. If the Drive upload then throws, the route returns a 502 and never reaches `mutateLibraryState`. The Kindle send isn't recorded in `state.sent` and doesn't count toward the rate limit. The user is likely to retry, which emails the book to their Kindle a second time.

**Fix:**
1. If the email has been sent and the Drive upload fails, still persist the delivery: record `destinations: ["kindle"]`, plus `driveFileId` for any books that did upload before the failure.
2. Return 502 `DRIVE_SYNC_FAILED` with the existing "emailed to Kindle, but uploading to Google Drive failed" message, and include the updated `state` (0.2).
3. If persisting the state also fails, keep the existing "Delivery succeeded, but updating library-state.json … failed" wording (line 311).
4. Factor the "write sent records into state" logic into one function, e.g. `applyDeliveryToState(next, { fetched, destinationsBySlug, driveFileIds, sentAt, cacheBooksSubfolder })`. Use it here, in the oversized fallback (1.4), and in the normal path (lines 278-298), so the three can't diverge.

**Done when:** a route test with a mocked SMTP success and a failed Drive upload shows the state written with `destinations: ["kindle"]` and the response carrying `state`.

### 1.2 The library-state conflict check never raises a conflict

**File:** `src/lib/drive-state.ts:546-584` (`mutateLibraryState`)

**Problem:** The loop runs twice. On the second pass, `attempt === 0` (line 562) is false, so the mismatch check is skipped and the write goes ahead. The `409` at line 581 can never be thrown. Separately, the `modifiedTime` check happens before the write, so two writes landing close together can still overwrite each other. The doc comment claims more protection than the code gives.

**Fix:**
1. Give `mutateLibraryState` an options argument, `{ maxAttempts = 3 }`. On every attempt that finds a mismatch, `continue`. Once attempts run out, throw `DriveApiError(..., 409)`.
2. Update the doc comment. It reduces the race window but does not remove it; say so.
3. Add `"CONFLICT"` to `ApiErrorCode`.
4. **State route only:** in `handleDriveError` (`src/app/api/v1/state/route.ts:18`), map status 409 to `apiError(409, "CONFLICT", "Your library was updated elsewhere. Please try again.")`. Retrying is safe here, because the patch actions are idempotent (add/remove, set).
5. **Deliver route:** do *not* use the "try again" message. By the time state is written, the email may already be sent. Call `mutateLibraryState(..., { maxAttempts: 5 })` there. On any failure, including a 409, keep the "Delivery succeeded, but updating library-state.json … failed" message (line 311).
6. The Drive save route's folder-cache write (already `.catch(() => {})`) needs no change.

**Done when:** a unit test with mocked `fetch` shows that a mismatch on every attempt produces a 409 after `maxAttempts`, and a mismatch on the first attempt only produces exactly one write.

### 1.3 Drive save can store an HTML error page as an image

**File:** `src/app/api/v2/drive/save/route.ts:111-131`

**Problem:** If the request includes `mimeType`, it replaces the upstream `Content-Type`, and the upstream type is never checked. That skips the `text/html` guard. `ArtworkDetailModal.tsx:149` always sends `mimeType: "image/jpeg"`, so a museum "blocked" page gets saved to Drive as a `.jpg`. That is exactly the case the guard was written for. The body is also read with no size cap.

**Fix:**
1. Always read the upstream `Content-Type`. Reject `text/html` and `application/xhtml+xml` no matter what the client sent.
2. Use the client's `mimeType` only as a fallback, when the upstream type is missing or is `application/octet-stream`.
3. Check the file signature for the declared type, and return a 422 on a mismatch:

   | Type | Signature |
   |---|---|
   | JPEG | `FF D8 FF` |
   | PNG | `89 50 4E 47` |
   | WebP | `RIFF` at bytes 0-3 and `WEBP` at bytes 8-11 |
   | PDF | `%PDF-` |
   | MP3 | `ID3` at byte 0, **or** a frame sync anywhere in the first 4 KB |

   A frame sync is a `0xFF` byte followed by a byte `b` where `(b & 0xE0) === 0xE0`. Don't require it at byte 0: scanning the first few KB is more robust against leading padding or junk.
4. Read the body with `readBodyWithLimit` (0.1), capped at `MAX_SAVE_BYTES = 50 * 1024 * 1024`. The whole file sits in memory, and the route has a 20-second fetch timeout and `maxDuration = 60`. On top of that, `drive-upload.ts:119` copies it again (`new Uint8Array(buffer)`). If passing the `Buffer` directly as the body type-checks, drop that copy. If it doesn't, keep the copy and treat peak memory as twice the cap.

**Done when:** tests cover an upstream that returns `text/html` with `mimeType: "image/jpeg"` (rejected), a valid JPEG (accepted), an MP3 whose sync frame comes after some leading bytes (accepted), and an oversized `content-length` (rejected before download).

### 1.4 The oversized-delivery fallback reports success after a failure

**File:** `src/app/api/v1/deliver/route.ts:178-224`

**Problem:** When the EPUBs are too big to email and `saveToDrive` is on, the route uploads them to Drive instead. If that upload throws, the catch block (line ~204) only logs the error. The 413 response still says "Saved to your Google Drive … instead." Even when the upload works, the client never gets the updated state. The fallback's state write (lines 192-203) also skips the `cacheBooksSubfolder` step that the normal path does (line 285).

**Fix:**
1. Track whether the fallback upload actually succeeded (`let fallbackSaved = false`).
2. Choose the message based on that flag. If it failed, say the files were too large to email and that saving to Drive also failed.
3. **Keep HTTP 413.** Don't switch to 200 with a "partial" flag, because callers could mistake that for success. When the fallback succeeded, include the updated `state` in the 413 body (0.2).
4. Write the state with `applyDeliveryToState` (1.1), which also caches the Books subfolder.

### 1.5 The rate limit counts Drive-only saves

**File:** `src/app/api/v1/deliver/route.ts:31-41`, `:131-138`

**Problem:** The rate limit is there to protect the SMTP account, but it runs on every request, including Drive-only saves (`sendToKindle: false`). It also counts every record in `state.sent`, whatever its destination. Saving several books to Drive can block Kindle sends for 10 minutes.

**Fix:**
1. Run the rate-limit check only when `sendToKindle` is true.
2. In `countRecentDeliveries`, count only records whose `destinations` include `"kindle"`.
3. Change the message to "15 Kindle deliveries per 10 minutes."
4. Move the Kindle-email check (line 120) and the rate-limit check above `resolveWingDriveFolder` (line 98). That way a rejected request has no side effects: `resolveWingDriveFolder` can create Drive folders.
5. **Known limitation, deliberately left alone:** the count uses the latest `sentAt` per slug, so re-sending the same book within the window doesn't add to it. Add a persisted `deliveryLog` only if you decide that matters. For an invite-only app, the steps above are enough.

### 1.6 Drive "duplicate-safe" upload matches by filename only

**File:** `src/lib/drive-upload.ts:37-72`

**Problem:** If any file in the folder has the same name, its ID is returned and nothing is uploaded (line 71). Two different works whose sanitized filenames match will silently point to the first file.

**Fix:**
1. Add a required `sourceId` parameter to `uploadFileToDrive`. Compute `sourceHash = sha256(sourceId)` as hex (`node:crypto`; 64 characters).
2. On upload, set `appProperties: { axSrc: sourceHash }`. Drive limits each appProperty to 124 bytes for key and value combined, and slugs can be up to 200 characters, so store the hash, never the raw ID. Confirm the limit at https://developers.google.com/drive/api/guides/properties.
3. Find existing files with **one** query:

   ```
   '<folder>' in parents and trashed = false and
   (appProperties has { key='axSrc' and value='<hash>' } or name = '<escaped filename>')
   ```

   Use `pageSize=10` and `fields=files(id,name,appProperties)`. Check this query syntax at https://developers.google.com/drive/api/guides/search-files.
4. Choose a result in JavaScript:
   - A file whose `axSrc` matches: reuse it.
   - Otherwise, a file with the same name and **no** `axSrc` (uploaded before this change): reuse it.
   - Otherwise (only same-name files with a different `axSrc`): upload a new file.
5. Pass `sourceId` through every path:
   - `deliver/route.ts` uses `book.slug`.
   - `drive/save/route.ts`: add `sourceId: z.string().trim().min(1).max(200)` to `SaveToDriveSchema` (line 38) and pass it through.
   - `ArtworkDetailModal.tsx` (~line 140) sends `artwork.id`.
   - `ConservatoryConsole.tsx` (`handleSaveMediaToDrive`, line 365, and its callers such as line 580) sends the recording or score ID.

### 1.7 Art search: medium filters miss results, and `hasNext` is unreliable

**File:** `src/app/api/v2/art/search/route.ts`

**Problems:**
- With no search text, the Art Institute of Chicago (AIC) query defaults to `"painting"` (line 152). Results are then filtered by medium, so Sculpture, Photography, and Drawings & Prints mostly come back empty from that museum.
- `mediumToCmaType("Drawings & Prints")` (line 34) returns only `"Print"`, so Cleveland Museum of Art (CMA) drawings are excluded at the API level. `mapCmaType` (line 16), however, maps both `drawing` and `print` to that category.
- `hasNext` (line 258) uses thresholds (15 and 10) that don't match the page sizes (20 and 25), and it is computed after filtering.

**Fix:**
1. **AIC: filter on their server (required).** Move the `is_public_domain` and artwork-type filters into the AIC search request instead of filtering afterward. Check the supported query syntax at https://api.artic.edu/docs/. When there's no search text, don't default to `"painting"`; rely on the type filter.
2. **CMA: include drawings.** For "Drawings & Prints", request both `Drawing` and `Print`. If the CMA API doesn't accept several types in one request (check https://openaccess-api.clevelandart.org/), make two requests and merge them, or drop the type parameter and filter locally.
3. **`hasNext`:** once filtering happens on the museums' servers, have each source return its raw result count, and set `hasNext` to `cmaRaw === 20 || aicRaw === 25`. Don't do this while filtering still happens locally, or you'll get empty pages with `hasNext: true`.

### 1.8 LibriVox search discards relevance order

**File:** `src/app/api/v2/literature/librivox/route.ts:181`

**Problem:** After merging title matches and then author matches, results are sorted by ID, newest first, so a better match can end up below an unrelated newer book.

**Fix:** For `q` searches, keep the merged order (title matches first, then author matches). Sort by ID only for the default browse (no `q` and no `id`), if at all.

### 1.9 `npm run lint` is broken

**File:** `package.json:9`

**Problem:** `"lint": "next lint"` doesn't work, because Next 16 removed `next lint` (see `node_modules/next/dist/docs/app/guides/upgrading/version-16.md`, lines 1096-1098). The repo also has no ESLint config, so the existing `eslint-disable` comments do nothing.

**Fix:** Follow the version-16 migration doc. Either run `npx @next/codemod@canary next-lint-to-eslint-cli .`, or add `eslint` and `eslint-config-next@16` with an `eslint.config.mjs` flat config and set `"lint": "eslint ."`. Then fix the reported errors, or explicitly justify any you suppress. Pay particular attention to `react-hooks/exhaustive-deps` at `LibraryConsole.tsx:141` and `CatHallwayCutscene.tsx:494`.

### 1.10 The Art and Music taste pickers swallow save errors

**Files:** `src/components/ArtTastePicker.tsx`, `src/components/MusicTastePicker.tsx`, and `handleSaveArtTastes` / `handleSaveMusicTastes` in `src/components/AlexandriaApp.tsx`

**Problem:** `TastePicker.tsx` catches save errors and shows them (lines 31, 64, 152). The Art and Music pickers don't, and the handlers in `AlexandriaApp.tsx` use `try/finally` with no `catch`. A failed save becomes an unhandled promise rejection, and the user sees nothing.

**Fix:** Catch errors and show them the same way `TastePicker` does. If 2.7's merged picker lands first, that fixes this too. Picker selection caps are **not** an issue: every option list is shorter than its limit in `PatchStateSchema`.

---

## Part 2: Design and maintainability

### 2.1 Cut the number of Drive calls on every request

**File:** `src/lib/drive-state.ts:440` (`readLibraryState`), `:266` (`resolveWingDriveFolder`)

**Problem:** Every state read makes 3-5 Drive calls in sequence. A plain GET also *creates* the `/Alexandria` folder if it's missing (line 444), even for legacy users whose state lives in `/Standard Ebooks`.

**Fix:**
1. Split `findOrCreateAlexandriaRoot` into a `find` step and a `create` step. In `readLibraryState`, look in this order: find the root without creating it, then the state file in the root, then the legacy folder and its state file, and only if none of those exist, create the root and the state file.
2. Add a module-level cache: `Map<email, { fileId, folderId, cachedAt }>` with a TTL of about 10 minutes. Pass the user's email into `readLibraryState` and `mutateLibraryState` (it's on `auth.user.email`).
3. **On a cache hit, fetch two things in parallel** with `Promise.all`: the metadata (`GET /files/{id}?fields=modifiedTime,trashed`) and the content (`?alt=media`). The metadata is needed because:
   - `modifiedTime` only comes from metadata, not the content request. Without it, the conflict check in 1.2 silently switches off.
   - Fetching a file by ID can still succeed after it has been trashed, so a 404 check alone won't catch a trashed state file.
4. If either request returns 404, or `trashed === true`, drop the cache entry and resolve again from scratch.
5. Don't remove the fresh read inside `mutateLibraryState`. In the deliver route especially, the state must be re-read after the slow EPUB download and SMTP send, or concurrent changes get overwritten. The routes may reuse `fileId` and `folderId` from their first read; the cache in step 2 handles that.

### 2.2 Consolidate the Drive helpers

**Problem:** The "list with query, order by createdTime asc, take the first" pattern is written out 5 times in `drive-state.ts`. `escapeDriveQueryLiteral` is defined three times (`src/lib/drive-state.ts:45`, `src/lib/drive-upload.ts:16`, `src/app/api/v1/drive/folders/route.ts:25`). `drive-upload.ts` and the folders route call `fetch` directly.

**Fix:** Create `src/lib/drive-client.ts` exporting `driveFetch`, `escapeDriveQueryLiteral`, `driveFindFirst(accessToken, query, fields)`, and `DriveApiError`. Point the Drive code at it, with two exceptions:
- **Keep the resumable-upload PUT (`drive-upload.ts:113-130`) as its own `fetch`.** It goes to the upload address Drive returned, and its failure handling is different.
- **Keep the folders route's 403 branch** (`src/app/api/v1/drive/folders/route.ts:71-77`), which returns `DRIVE_SCOPE_REQUIRED`. If that route moves to `driveFetch`, check `DriveApiError.status === 403` and return the same response.

Apart from those two, this should not change any behavior.

### 2.3 One client-side helper for delivery

**Problem:** The `POST /api/v1/deliver` call and its error parsing are copied into `BookDetailModal.tsx:~130`, `DeepStacksShelf.tsx:~279`, and `ConservatoryConsole.tsx:~415`.

**Fix:** Add `src/lib/client/deliver.ts`, exporting something like:

```ts
deliverItems(input: DeliverInput): Promise<
  | { ok: true; data: DeliverResponse }
  | { ok: false; code?: ApiErrorCode; message: string; state?: LibraryState }
>
```

- Use it at all three call sites.
- Send `fallbackEpubUrl` whenever the item has one. Only Gutenberg items do; Standard Ebooks books and Mutopia scores don't.
- When an error response carries `state` (1.1's 502, 1.4's 413), call `onStateUpdated(state)` before showing the error.

### 2.4 Fix names that no longer match behavior

- `fetchVerifiedEpub` (`src/lib/epub-fetch.ts`) also fetches Mutopia PDFs. Rename it to `fetchVerifiedDocument`, or split it into `fetchVerifiedEpub` and `fetchMutopiaPdf`. Its doc comment sits above `isValidPdfBinary` (line 206); move it.
- `EPUB_FETCH_FAILED` is used for music, art, LibriVox, and Gutenberg search failures. Add `UPSTREAM_FETCH_FAILED` and use it everywhere except actual EPUB and PDF downloads.
- The mailer (`src/lib/mailer.ts`) says "from Standard Ebooks" and "N Standard Ebooks" for every source. Make the text neutral ("Delivered via Alexandria"), or base it on the source.

The rate-limit changes moved to 1.5.

### 2.5 Stop out-of-order state updates

**File:** `src/components/LibraryStateProvider.tsx:150`

**Problem:** `patchState` doesn't serialize requests. Quick taps send concurrent PATCHes. On the server they race each other: two writes can produce the same `rev`, and with 1.2 in place they can hit avoidable 409s. On the client, the responses can come back out of order.

**Fix:**
1. **Main fix: queue PATCHes.** Chain every `patchState` call through a single promise held in a ref, so only one PATCH is in flight at a time and they reach the server in order. A failed PATCH must not break the chain; catch it, then continue.
2. **Backup: a `rev` guard.** Keep the latest applied `rev` in a ref. `applyState`, which is also fed by deliver responses that the queue doesn't cover, and `patchState` apply incoming state only if `incoming.rev >= revRef.current`.
3. The initial load and `refresh()` set `revRef` **unconditionally**. If the state file was recreated at `rev: 0`, it must not be ignored as stale.

### 2.6 Load static JSON in one shared way

**Problem:** `CatalogProvider`, `GalleryConsole`, `ConservatoryConsole`, and `chiptune/page.tsx` each implement their own fetch-once cache. `GrandSearchConsole.tsx:87-90` fetches `art-highlights.json` and `mutopia-catalog.json` again without one. Together these files are about 5.8 MB.

**Fix:** Add `src/lib/client/static-data.ts` with a generic `loadStaticJsonOnce<T>(path)`: a module-level cache plus de-duplication of in-flight requests. Replace all the per-file copies with it. Moving search to the server is a possible later step and is out of scope here.

### 2.7 Break up the largest components (lower priority; do after Part 1)

- `AlexandriaWorkspace` in `src/components/AlexandriaApp.tsx` has about 25 `useState` calls. Extract:
  - `useWingTransition()`: the `handleChangeWing` timing logic and `lobbyTransition` state.
  - `useSurpriseChoreography()`: the near-identical art and music surprise handlers (the inline `onStartArtSurprise` and `onStartMusicSurprise`) plus `handleSurpriseMe`.
  - The library cat button and its state, as its own component.
- `TastePicker`, `ArtTastePicker`, and `MusicTastePicker` are near-duplicates. Make one generic `TastePicker` driven by a config of tabs, option lists, and per-tab caps. Keep `TastePicker`'s error handling (this also closes 1.10).
- `ConservatoryConsole.tsx`, `src/app/chiptune/page.tsx`, and `src/lib/chiptune-synth.ts` are each over 1,100 lines. Split them by responsibility (data loading, playback, presentation) only when you next need to change them. Don't refactor them for their own sake.

---

## Part 3: Tests

There are none. Add `vitest` as a dev dependency with a `"test": "vitest run"` script. Start with pure and server logic:

- `normalizeLibraryState`: malformed input, missing fields, duplicates, unsafe URLs, and `rev` handling.
- `PatchStateSchema` and `DeliverSchema`: host allowlists, Kindle email rule, size limits.
- `mutateLibraryState` with mocked `fetch`: the cases in 1.2, including a custom `maxAttempts`.
- `readBodyWithLimit`: over the limit by `content-length`, over the limit while streaming, under the limit.
- `epub-fetch.ts`: `isValidEpubBinary`, `extractMetaRefreshEpubUrl` (it must reject other origins), `extractCompatibleEpubHref`, `sanitizeEpubFilename`.
- Drive save route: the cases in 1.3.
- Deliver route:
  - Kindle succeeds and Drive fails, so the state is still recorded (1.1).
  - Oversized-fallback success and failure messages, and `state` in the 413 body (1.4).
  - Drive-only saves skip the rate limit and don't count toward it (1.5).
- `uploadFileToDrive`: choosing a result when files match by hash, match only by name (legacy), or share a name but have a different hash (1.6).
- `LibraryStateProvider`: queued PATCHes run in order, and a stale `rev` is ignored (2.5).

---

## Part 4: Minor

### 4.1 Token refresh isn't saved to the session

**Files:** `src/auth.ts:6`, `src/lib/auth-guard.ts:8`, `src/components/AlexandriaApp.tsx:901`

**Problem:** `auth-guard.ts` refreshes an expired Google token on every API call but can't write it back to the session cookie. The `jwt` callback in `auth.ts` *does* save it, but only refreshes when under 60 seconds remain (`TOKEN_REFRESH_BUFFER_MS = 60_000`). Google access tokens last about an hour, so polling the session occasionally won't line up with that window. For example, at a 45-minute poll, the poll at minute 45 sees 15 minutes left and does nothing, and the next poll isn't until minute 90. That leaves about 30 minutes where every API call repeats the refresh.

**Fix:**
1. Define the buffer once and export it. Raise it to 10 minutes (`10 * 60_000`) and use it in both `auth.ts` and `auth-guard.ts`.
2. Set `refetchInterval={5 * 60}` on `<SessionProvider>` (`AlexandriaApp.tsx:901`), so the session is polled inside the refresh window. `refetchInterval` is a supported prop in the installed next-auth (`node_modules/next-auth/lib/client.d.ts:91`).
3. Optional: in `auth-guard.ts`, keep refreshed tokens in a small in-memory cache, keyed by a hash of the refresh token, until their `expiresAt`. That way bursts of API calls don't each refresh.

### 4.2 The MIDI route leaks internal error text

`src/app/api/chiptune/midi/route.ts:87` returns `err.message` to the client. Return a generic message and log the details on the server.

### 4.3 The XML entity decoder double-decodes

**File:** `src/app/api/v2/literature/gutenberg/route.ts:183`

**Problem:** The chained `.replace()` calls turn `&amp;lt;` into `<`.

**Fix:** Replace the chain with a single-pass regex replacer: `/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi`, with one callback that decodes each match once. For numeric entities, use `String.fromCodePoint`. Leave the entity unchanged if the number is invalid or above `0x10FFFF`, because `fromCodePoint` throws a `RangeError` for those.
