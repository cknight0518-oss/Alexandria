# Master Build Specification: Alexandria v2 (The Grand Public Domain Library)

> **Branch:** `v2/public-domain` (local development branch off `main`; nothing pushed or merged until approved)
> **Tracking Convention:** Scoped Conventional Commits (`feat(foundation):`, `feat(literature):`, `feat(art):`, `feat(music):`, `feat(lobby):`, `fix(...):`) across 4 independently shippable, verifiable milestones.

---

## 1. Project Vision & Core Evolution

**Alexandria v1** is an invite-only, 8-bit RPG-themed PWA that turns Standard Ebooks' ~1,550 curated public-domain books into a tactile private library with one-tap Kindle and Google Drive delivery.

**Alexandria v2** expands Alexandria into a **three-wing Great Library of the Public Domain**—spanning **Literature**, **Fine Art**, and **Music**—while preserving v1's core architectural strengths:
* **Zero Central Database:** Lazy-loaded static curated indexes + cached federated live search APIs + per-user state stored in each user's own Google Drive (`library-state.json`).
* **8-Bit RPG Craft:** Opens in an 8-bit **Grand Lobby** showing three vaulted wing entrances; selecting or switching wings zooms the camera smoothly into each room's living backdrop, unified by a cross-media **Grand Search**.
* **Backward Compatible:** All existing v1 users, `library-state.json` files, Standard Ebooks slugs, TBR lists, and Kindle settings continue working seamlessly.

---

## 2. Architecture: Static-First Curated Indexes + Federated Live Search

Because the full public domain spans hundreds of thousands of works, v2 uses a **Static-First Hybrid Model** engineered for Vercel Hobby limits (4.5 MB non-streamed response cap, 100 GB bandwidth, Fluid Compute):

| Layer | Data Source | Strategy |
| :--- | :--- | :--- |
| **Lazy-Loaded Static Curated Indexes** (`public/data/*.json`) | Standard Ebooks (`catalog.json`, ~1,550 books), LibriVox Match Map (`librivox-matches.json`), Curated Fine Art Highlights (`art-highlights.json`, ~1,500–2,500 CC0 works), Mutopia Sheet Music (`mutopia-catalog.json`, ~2,100 scores) | **Fetched lazily per wing** on first entry and cached in memory (never preloaded together on initial `/` load). Powers instant browsing, Taste Pickers, Surprise Me, instant cross-matching, and instant Grand Search with zero upstream flakiness. |
| **Federated Live Search** (`/api/v2/*` Route Handlers) | Project Gutenberg (Gutendex), LibriVox, Cleveland Museum of Art, Art Institute of Chicago, Internet Archive (verified PD/CC0 audio only) | Proxied & normalized server-side with `Cache-Control` / Next Data Cache and graceful per-source timeouts so one slow upstream never blocks the others. Media >2 MB is streamed or linked directly—never buffered over Vercel's 4.5 MB response cap. |
| **Per-User State & Storage** | User's own Google Drive (`library-state.json` + auto-organized wing subfolders) | Uses v1's existing `https://www.googleapis.com/auth/drive` scope (OAuth Testing mode for invite-only users). Uses **`uploadType=resumable`** for media uploads >5 MB and revision-guarded state writes. |

---

## 3. Navigation, Grand Lobby & Global UI

### A. Opening Scene: The Grand Lobby & Wing Camera Zoom *(Built in Milestone 4 once all 3 wings are live)*
* **The Grand Lobby:** Alexandria opens in an 8-bit **Grand Lobby** (stone/marble hall, flickering braziers, drifting dust motes) showing three illuminated vaulted archways:
  * **Left Arch — 📖 The Reading Room** (warm wooden shelves, candle glow, library cat)
  * **Center Arch — 🎼 The Conservatory** (brass sconces, gramophone/organ silhouette, drifting pixel notes)
  * **Right Arch — 🖼️ The Gallery** (crimson velvet walls, illuminated gold-framed canvases)
* **Zoom-In & Wing-to-Wing Transitions:** Selecting a wing from the Lobby (or switching wings anytime from the HUD) triggers a smooth **8-bit camera zoom/pan transition** into the destination wing's living backdrop (honoring `prefers-reduced-motion`).
* **Mobile GPU Budget:** Off-screen living backdrops unmount immediately after the transition completes so only one animated room stays mounted in the DOM at a time.

### B. Compact Top HUD & Wing Switcher
* Desktop (`>=640px`): Compact wing pill group (`🏛️ Lobby`, `📖 Reading Room`, `🖼️ Gallery`, `🎼 Conservatory`, `✦ Grand Search`) alongside existing `⚙ SETTINGS` and `♪ AUDIO`.
* Mobile (`<640px`): Compact single-button Wing Switcher dropdown/drawer so the sticky HUD stays single-row and never crowds cards.

### C. Per-Wing Taste Pickers
* Tastes are collected **separately per wing** the first time a user visits that wing (and editable anytime):
  * **Literature Tastes** *(existing)*: Broad (`Fiction`, `Nonfiction`), Genres, Moods.
  * **Art Tastes** *(new)*: Movements/Eras (`Renaissance`, `Dutch Golden Age`, `Impressionism`, `Post-Impressionism`, `Japanese Woodblocks`, `Romanticism`, `Classical & Neoclassical`, `Early Photography`), Mediums (`Paintings`, `Drawings & Prints`, `Photography`, `Sculpture`), Subjects (`Landscapes`, `Portraits`, `Mythology`, `Still Life`, `Cityscapes & Seascapes`).
  * **Music Tastes** *(new)*: Eras (`Baroque`, `Classical`, `Romantic`, `Impressionist`, `Early Jazz & Ragtime`, `Folk & Traditional`), Instrumentation (`Solo Piano`, `Orchestral`, `Chamber & Strings`, `Vocal & Choral`, `Guitar & Lute`), Moods.

### D. Space-Conscious Persistent 8-Bit Mini-Player
* Powered by a single top-level `AudioPlayerProvider` (used by LibriVox audiobook previews and Conservatory recordings).
* **Zero footprint when idle:** Completely hidden until a track is played.
* **Compact active mode:** Slim floating pill (~48px tall) with play/pause, track title, scrub bar, "Jump to item" button, and close (`×`).
* **Collapsible corner puck:** One tap collapses the pill into a tiny glowing **`♪`** corner puck so cards and modals never feel cramped.
* **Audio handoff & iOS Safari fix:** Automatically pauses Alexandria's Web Audio chiptune study ambience while a real track is playing, and resumes ambience (if enabled) when stopped. Update `src/lib/audio-engine.ts` to handle both `"suspended"` and iOS Safari's `"interrupted"` `AudioContext.state`.

### E. Grand Search Mode
* Single query bar (e.g., `"Impressionism"`, `"Shakespeare"`, `"Nocturne"`, `"Beethoven"`) immediately searches all **3 local static indexes** (`catalog.json`, `art-highlights.json`, `mutopia-catalog.json`) with zero wait, plus an optional/progressive **"Search Deep Archives"** live fan-out (with a 4s per-source timeout budget) so Grand Search never hangs.

---

## 4. Wing 1: The Reading Room (Literature)

Delivery-first (synopsis + Kindle/Drive delivery; no heavy server-side EPUB excerpt unzipper). Three shelves:

### Shelf 1: Curated Main Floor — Standard Ebooks *(existing)*
* ~1,550 artisanal EPUBs from `public/data/catalog.json` (ranked first in Literature search).
* **Instant Audiobook Badge:** Pre-matched against LibriVox into `public/data/librivox-matches.json` (`scripts/sync-librivox-matches.ts`) so a glowing **`🎧 AUDIOBOOK`** badge appears instantly on matching book cards, with a one-tap **Preview / Go to Audiobook** action in the Book Detail Modal.

### Shelf 2: The Deep Stacks — Project Gutenberg (via Gutendex API)
* Access to ~70,000+ public-domain EPUBs (`https://gutendex.com/books`), aggressively cached server-side (`s-maxage=86400`) to shield against Gutendex latency/cold starts.
* **Deterministic Dusty-Antique Procedural Covers (All Deep Stacks Books):**
  * Pure SVG/CSS `ProceduralBookCover` component seeded deterministically from `gutenbergId + title + subjects`.
  * Genre-matched worn leather/cloth palettes, raised left-edge spine ribs, gold-foil pixel borders, corner clasps, subtle dust/grain texture, subject emblem, and embossed title/author plate.
* **Deduplication & Namespacing:** Deduplicated against Standard Ebooks by normalized `(title, author)` (prioritizing Standard Ebooks). Gutenberg slugs use `gutenberg:<id>` (v1 slugs untouched).
* **Resilient EPUB Delivery:** Extend `DeliverBookSchema` and `src/lib/epub-fetch.ts` to allow Gutenberg EPUBs with **mirror fallback** (`www.gutenberg.org` → `gutenberg.pglaf.org` / Internet Archive Gutenberg mirror) to survive Gutenberg's occasional 403 blocks on AWS/Vercel IPs. Prefer `epub3`/`epub.images` and fall back to `epub.noimages` if an illustrated edition exceeds Gmail's 18 MB raw attachment limit.
* **Audiobook Matching:** Cached on-demand LibriVox match check when opening a Deep Stacks book modal, lighting up the same **`🎧 AUDIOBOOK`** badge.

### Shelf 3: Audiobooks — LibriVox
* Access to ~20,000+ unabridged public-domain audiobooks (`https://librivox.org/api/feed/audiobooks/?extended=1&format=json`, querying `title` or `author` separately to avoid LibriVox's combined-query quirk).
* **Preview-First & Light:**
  * In-app Chapter 1 / sample preview via the persistent mini-player (streaming directly from Archive.org MP3 URLs—zero Vercel bandwidth).
  * Direct browser download link for the full-book ZIP (`url_zip_file`, never routed through Vercel since ZIPs can exceed 500 MB) plus individual chapter MP3 links.
  * Collapsible **"How to Listen"** compatibility tip beside the download button:
    * *Best apps:* **BookPlayer** (iOS), **Voice / Smart AudioBook Player** (Android), **Apple Books**, **VLC**, **Google Drive**.
    * *Notes:* Standard DRM-free MP3s (works via Local Files/Uploads on Spotify & YouTube Music; not supported on Audible).

*(Internet Archive is excluded from Literature to keep all texts 100% open public domain with clean EPUB formatting and no lending walls.)*

---

## 5. Wing 2: The Gallery (Fine Art)

### Static-First Curated Highlights + Live Museum Search
1. **Curated Highlights Index (`public/data/art-highlights.json`):**
   * Pre-compiled locally via `scripts/seed-art-highlights.ts` (~1,500–2,500 iconic CC0 Fine Art works from **Cleveland Museum of Art**, **The Met**, and **Art Institute of Chicago**).
   * Eliminates The Met's N+1 search problem and makes default Gallery browsing, Art Taste Picker recommendations, Art Surprise Me, and Grand Search **instant**.
2. **Live Deep Fine Art Search (`/api/v2/art/search`):**
   * Primary live adapters: **Cleveland Museum of Art Open Access API** (`openaccess-api.clevelandart.org/api/artworks`) + **Art Institute of Chicago API** (`api.artic.edu/api/v1/artworks/search`), both single-request rich JSON APIs.
   * **Strict Fine Art Filtering:** Strictly `Paintings`, `Drawings & Prints`, `Photography`, and `Sculpture`—excluding armor, furniture, ceramics, textiles, coins, and utilitarian artifacts.

### Image Rendering & Gallery Actions
* **Direct CDN Rendering:** Render museum thumbnails and deep-zoom images directly in the browser via `<img referrerPolicy="no-referrer">` (never buffering large artworks through `/api/v1/cover` to avoid Vercel's 4.5 MB cap and AIC Cloudflare server-fetch blocks). Cap AIC IIIF requests at `/full/1686,/0/default.jpg` (with full-res link for download).
* **Full-Screen Deep Zoom / Inspect:** Interactive pan & zoom modal + toggleable museum curator placard (artist, dates, medium, dimensions, museum, credit line).
* **Save High-Res to Google Drive (with Direct Download Fallback):** Uses resumable Drive upload via `/api/v2/drive/save`; if an upstream host (e.g., AIC Cloudflare) returns 403 to the serverless function, cleanly offers one-tap direct browser download.
* **Favorites & Personal Exhibits:** Save artworks to named exhibits (e.g., `"Favorites"`, `"Nocturnes"`) storing lightweight metadata snapshots in `library-state.json` for instant rendering.

---

## 6. Wing 3: The Conservatory (Music)

Two tightly linked shelves inside the Conservatory:

### Shelf 1: Public-Domain Recordings (Verified PD/CC0 Only)
* Federated search against **Internet Archive** strictly constrained to verified public-domain/CC0 audio (`collection:(musopen)` or verified pre-1926 `78rpm` with explicit `licenseurl` / `date:[1890 TO 1925]` guardrails—no `audio_music` copyright pollution).
* **Wikimedia Commons Audio is intentionally excluded** because its `.ogg` files do not play in Safari/iOS `<audio>`.
* Cached two-step resolution (`advancedsearch.php` → `archive.org/metadata/{identifier}`) to select clean `.mp3` stream URLs for the persistent mini-player, direct download, and Drive save.

### Shelf 2: Sheet Music — Mutopia Project
* ~2,100 cleanly engraved public-domain PDF + MIDI scores (zero 15-second IMSLP wait gate).
* Pre-indexed via `scripts/sync-mutopia.ts` into `public/data/mutopia-catalog.json` for instant search, instrument/composer/era filtering, and instant cross-matching.
* Supports in-modal open/preview, direct PDF download, **Save to Google Drive**, and **Send PDF to Kindle** (generalizing `src/lib/mailer.ts` for `application/pdf` and `src/lib/epub-fetch.ts` for `%PDF-` magic-byte verification alongside `PK`).

### Signature Feature: Recording ↔ Sheet Music Cross-Matching
* Deterministic matcher (`src/lib/music-match.ts`) normalizes composer surnames + catalog/opus numbers (`Op.`, `BWV`, `K.`, `RV`, `D.`, `Hob.`, `S.`) + work titles.
* **On a Recording matching a Mutopia Score:** Two glowing gold buttons appear:
  1. **`[🎼 VIEW SHEET MUSIC]`** — jumps directly to the linked Mutopia score (while the recording keeps playing in the mini-player!).
  2. **`[⬇ DOWNLOAD SONG + SCORE]`** — downloads / saves both together.
* **On a Mutopia Score matching a Recording:** Two glowing gold buttons appear:
  1. **`[♪ LISTEN TO RECORDING]`** — jumps to / plays the linked recording.
  2. **`[⬇ DOWNLOAD SCORE + SONG]`** — downloads / saves both together.

---

## 7. Unified User State (`library-state.json` v2) & Google Drive Hardening

### A. Backward-Compatible `LibraryState` (`schemaVersion: 2`)
Existing v1 fields (`kindleEmail`, `senderWhitelisted`, `driveFolderId`, `driveFolderName`, `tastes`, `tbr`, `sent`) remain untouched. `normalizeLibraryState()` seamlessly upgrades v1 files in memory:

```ts
export interface SavedMediaSnapshot {
  id: string;           // e.g. "met:436535", "mutopia:123", "ia:musopen-chopin"
  title: string;
  creator: string;
  thumbUrl?: string;
  sourceUrl?: string;
  savedAt: string;
}

export interface WingFolderRef {
  id: string;
  name: string;
  isCustom?: boolean;   // false/undefined = auto-created subfolder; true = user override
}

export interface WingDriveFolders {
  books?: WingFolderRef;
  audio?: WingFolderRef;
  sheetMusic?: WingFolderRef;
  art?: WingFolderRef;
}

export interface LibraryStateV2 extends LibraryState {
  schemaVersion: 2;
  rev: number;          // monotonic revision counter for conflict detection
  musicTastes?: { eras: string[]; instruments: string[]; moods: string[]; completed?: boolean };
  artTastes?: { movements: string[]; mediums: string[]; subjects: string[]; completed?: boolean };
  savedAudio: SavedMediaSnapshot[];
  savedScores: SavedMediaSnapshot[];
  savedArt: SavedMediaSnapshot[];
  exhibits: Record<string, { name: string; items: SavedMediaSnapshot[]; createdAt: string }>;
  wingFolders?: WingDriveFolders;
}
```

### B. Drive Hardening & Folder Precedence
1. **Resumable Uploads (`src/lib/drive-upload.ts`):** Replace `uploadType=multipart` (hard 5 MB Google Drive cap) with **`uploadType=resumable`** so 10–50 MB artworks, illustrated EPUBs, PDFs, and MP3s upload reliably.
2. **State Safety (`src/lib/drive-state.ts`):**
   * Never silently fall back to `DEFAULT_LIBRARY_STATE` on a transient JSON parse error (throw `DriveApiError` instead so corrupt reads can never wipe user state).
   * Check Drive `modifiedTime` / `rev` before writing, retrying once on concurrent modification.
3. **Subfolder Precedence & Deduplication:**
   * **Books precedence:** `wingFolders.books` (if custom override set) → v1 `driveFolderId` (if user picked one) → auto-created `/Books` subfolder under root Alexandria folder.
   * **Audio / Sheet Music / Art:** `wingFolders.<wing>` (if custom override set) → auto-created `/Audio`, `/Sheet Music`, `/Art` subfolder under root folder.
   * Cache auto-created subfolder IDs inside `library-state.json` (`wingFolders`) after lookup (`orderBy=createdTime asc`) to avoid duplicate subfolder creation on rapid saves.

---

## 8. API Surface & Caching Strategy

All routes enforce `requireAuthorizedUser`, Zod input validation, and the standard `{ error: { code, message, details? } }` envelope:

* `POST /api/v1/deliver` *(extended)* — Supports `standardebooks.org`, `gutenberg.org` (+ mirror fallback & `noimages` fallback), and `mutopiaproject.org` PDFs (`%PDF-` + `application/pdf`).
* `GET /api/v2/literature/gutenberg?q=&topic=&page=` — Cached Gutendex proxy, deduplicated against Standard Ebooks.
* `GET /api/v2/literature/librivox?title=&author=&q=` — LibriVox audiobook search (`extended=1`) returning chapter preview stream + direct ZIP link.
* `GET /api/v2/art/search?q=&medium=&movement=&page=` — Federated Fine Art search (Cleveland Museum + AIC), strictly Fine Art mediums.
* `GET /api/v2/music/recordings?q=&era=&instrument=` — Verified PD/CC0 Internet Archive audio search + cached metadata MP3 resolution + Mutopia cross-match enrichment.
* `POST /api/v2/drive/save` — Resumable Drive upload for verified remote media (artwork JPEG/PNG, Mutopia PDF, MP3) into the user's auto-organized or custom wing folder, returning clean fallback signal if upstream blocks server-side fetch.
* `GET /api/v2/search?q=` — Optional "Deep Archives" live fan-out complementing Grand Search's instant client-side search across static wing indexes.

---

## 9. Phased Build Milestones (Trackable on `v2/public-domain`)

Re-sequenced so **every milestone ships real, usable content** before wrapping all three wings in the Grand Lobby:

### Milestone 1 — Foundation, Drive Hardening & Reading Room v2
* Upgrade `src/types/state.ts` & `src/lib/drive-state.ts` to `schemaVersion: 2` (revision-safe writes, no silent state wipe, `SavedMediaSnapshot`, `wingFolders` precedence).
* Upgrade `src/lib/drive-upload.ts` to **`uploadType=resumable`** (removing the 5 MB cap) + auto-organized wing subfolders & Settings overrides.
* Build global `AudioPlayerProvider` (collapsible floating pill + `♪` corner puck + ambience handoff + iOS `"interrupted"` fix).
* Build `ProceduralBookCover` (deterministic dusty-antique SVG bindings for all Deep Stacks books).
* Add `/api/v2/literature/gutenberg`, `/api/v2/literature/librivox`, `scripts/sync-librivox-matches.ts` (`public/data/librivox-matches.json`), and Gutenberg mirror + `noimages` delivery support in `/api/v1/deliver`.
* Wire Deep Stacks + Audiobooks shelves, instant `🎧 AUDIOBOOK` badges, and "How to Listen" compatibility tip into the Reading Room.

### Milestone 2 — The Gallery (Fine Art Wing)
* Build `scripts/seed-art-highlights.ts` → `public/data/art-highlights.json` (~1,500–2,500 iconic CC0 Fine Art works, lazy-loaded on Gallery entry).
* Build `/api/v2/art/search` (Cleveland Museum + AIC, strictly Fine Art mediums) and `/api/v2/drive/save` (resumable upload + direct-download fallback).
* Build Art Taste Picker, Velvet Gallery 8-bit backdrop, Gallery cards (`referrerPolicy="no-referrer"`), Full-Screen Deep Zoom + Museum Placard modal, Personal Exhibits (with embedded snapshots), and Art Surprise Me reveal.

### Milestone 3 — The Conservatory (Music + Mutopia Cross-Match)
* Build `scripts/sync-mutopia.ts` → `public/data/mutopia-catalog.json` (lazy-loaded on Conservatory entry).
* Generalize `src/lib/mailer.ts` (`application/pdf`) & `src/lib/epub-fetch.ts` (`%PDF-`) for Mutopia PDF delivery to Kindle & Drive.
* Build `/api/v2/music/recordings` (verified PD/CC0 Internet Archive audio + cached MP3 metadata) and `src/lib/music-match.ts` cross-matcher.
* Build Music Taste Picker, Conservatory 8-bit backdrop, Recordings + Sheet Music shelves, glowing **View Sheet Music / Go to Recording** + **Download Both Together** buttons, and Music Surprise Me reveal.

### Milestone 4 — The Grand Lobby, Camera Zoom Transitions & Grand Search
* Build the 8-bit **Grand Lobby** opening scene with three clickable vaulted archways (Reading Room, Conservatory, Gallery).
* Build smooth **camera zoom-in & wing-to-wing transitions** (unmounting off-screen rooms post-transition; honoring `prefers-reduced-motion`).
* Add responsive `TopHud` Wing Switcher (compact desktop pills + single-row mobile dropdown/drawer).
* Build **Grand Search** (instant client-side search across `catalog.json`, `art-highlights.json`, and `mutopia-catalog.json` + progressive "Search Deep Archives" live fan-out).
