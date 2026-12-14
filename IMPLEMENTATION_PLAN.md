# Alexandria: Implementation Plan for the Review Fixes

This document tells you (Antigravity) how to implement the fixes in `CODE_REVIEW_FIXES.md` (Revision 2): in what order, in which pull requests, how to verify them, and when to stop and ask.

`CODE_REVIEW_FIXES.md` says **what** to change; this document says **how to carry it out**. Item numbers (0.1, 1.1, 2.3, …) refer to that file. If the two documents conflict, `CODE_REVIEW_FIXES.md` wins on the content of a fix, and this plan wins on sequencing and process.

---

## 1. Ground rules

These are in addition to the ground rules in `CODE_REVIEW_FIXES.md`.

**Do:**
- Open pull requests against `main`. Don't push to `main` and don't merge anything yourself. The repository owner reviews and merges.
- Make one fix per commit. Use the repo's conventional-commit style and put the item number at the end, e.g. `fix(deliver): record Kindle send when Drive upload fails (1.1)`.
- Before each commit, run `npx tsc --noEmit` and `npx next build`. Once PR 1 lands, also run `npm run lint` and `npm test`. All four must pass.
- Write tests alongside each fix, using the cases listed in Part 3 of the fixes doc.
- Unit tests must never need real credentials or network access. Mock `fetch` and `nodemailer`.

**Don't:**
- Don't touch the Google OAuth scope or the sign-in flow, except for the token-timing change in 4.1.
- Don't edit `public/data/*.json`, the `scripts/` catalog sync scripts, or `.github/workflows/`. A bot commits catalog updates to `main` daily, so merge `main` into your branch before opening each PR.
- Don't add a CI workflow, new runtime dependencies, or new environment variables unless the owner asks. The only new dependencies this plan expects are dev dependencies: `vitest`, `eslint`, and `eslint-config-next`.
- Don't commit secrets or any `.env*` file.

## 2. Setup

1. `git fetch origin && git checkout -b fix/tooling origin/main`
2. Bring both plan documents onto your branch (they currently live only on `claude/zealous-fermi-ytizaq`):
   `git checkout origin/claude/zealous-fermi-ytizaq -- CODE_REVIEW_FIXES.md IMPLEMENTATION_PLAN.md`
   Commit them as the first commit of PR 1: `docs: add review fixes and implementation plan`.
3. `npm ci`
4. Read `AGENTS.md`, then the Next 16 docs it points to (`node_modules/next/dist/docs/`) for any Next API you touch.
5. The line numbers in the fixes doc refer to commit `b43dab2`. `main` has only moved by a catalog-data commit since then, so they should still match. Confirm each one before editing.

For running the app locally (only needed for the manual checks in section 6): the app reads `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `ALLOWED_EMAILS`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM`. Don't ask for these values in chat. If you need them, ask the owner to put them in `.env.local` themselves.

## 3. Work plan

Work in this order. Each PR branches from the latest `main`. If the previous PR hasn't been merged yet, you may branch from the previous PR's branch instead (a stacked PR); if you do, say so at the top of the PR description.

### PR 1: Tooling (`fix/tooling`)

| Order | Item | Notes |
|---|---|---|
| 1 | 1.9 Lint | Migrate off `next lint` as the item describes. |
| 2 | Test setup | Add `vitest` and a `"test": "vitest run"` script, plus one smoke test (e.g. `normalizeLibraryState({})` returns the default state). |
| 3 | Baseline tests | The Part 3 tests that need no code changes: `normalizeLibraryState`, `PatchStateSchema`, `DeliverSchema`, and the `epub-fetch.ts` helpers. |

**Lint baseline policy:**
- If the first lint run reports 30 or fewer errors, fix them in separate commits.
- If it reports more than 30, stop and report the count and a breakdown by rule before fixing anything.
- Never disable a rule project-wide to get a clean run.
- Warnings may stay for now; list them in the PR description.

This PR changes no runtime behavior.

### PR 2: Delivery and state correctness (`fix/delivery-state`)

| Order | Item | Depends on |
|---|---|---|
| 1 | 0.2 Error responses that can carry state | — |
| 2 | 1.2 Conflict check, plus the `maxAttempts` option | — |
| 3 | 1.1 Record Kindle send when the Drive upload fails; add `applyDeliveryToState` | 0.2, 1.2 |
| 4 | 1.4 Oversized-delivery fallback | 0.2, 1.1 |
| 5 | 1.5 Rate limit is Kindle-only; validate before any side effects | 1.1 |
| 6 | 2.3 Shared client delivery helper | 0.2, 1.1, 1.4 |

2.3 is in this PR because the three delivery call sites need it to read the `state` field that the error responses now carry. Keep it as its own commit, after the fixes.

Tests: the Part 3 cases for `mutateLibraryState` and for the deliver route.

### PR 3: Saving files to Drive (`fix/drive-save`)

| Order | Item | Depends on |
|---|---|---|
| 1 | 0.1 `readBodyWithLimit` helper, applied at all four call sites | — |
| 2 | 1.3 Drive save content-type and signature checks, 50 MB cap | 0.1 |
| 3 | 1.6 Dedupe uploads by hashed source ID (server, schema, and both client callers) | — |

**Before 1.6:** confirm that the Drive query syntax (`appProperties has { … } or name = …`) and the 124-byte appProperty limit match Google's current docs. The links are in the item. If either differs, stop and report (section 5).

Tests: the Part 3 cases for `readBodyWithLimit`, the Drive save route, and `uploadFileToDrive`.

### PR 4: Search fixes, UI error handling, and minor items (`fix/search-and-minor`)

| Order | Item | Notes |
|---|---|---|
| 1 | 1.7 Art search | Check both museum APIs' filter syntax first (links in the item). |
| 2 | 1.8 LibriVox ordering | |
| 3 | 1.10 Art and Music taste pickers show save errors | |
| 4 | 4.1 Token refresh timing | |
| 5 | 4.2 MIDI route error text | |
| 6 | 4.3 XML entity decoder | Add a unit test for `&amp;lt;` and an out-of-range numeric entity. |

### PR 5: Maintainability refactors (`refactor/drive-and-state`)

| Order | Item | Depends on |
|---|---|---|
| 1 | 2.2 Consolidate the Drive helpers | — |
| 2 | 2.1 Fewer Drive calls, plus the state-file cache | 1.2, 2.2 |
| 3 | 2.5 Queue PATCHes, plus the `rev` guard | — |
| 4 | 2.4 Fix names that no longer match behavior | — |
| 5 | 2.6 Shared static-JSON loader | — |

These must not change user-visible behavior. Say so in the PR description, and back it up with the existing tests passing unchanged, plus new tests for 2.1's cache-hit and invalidation paths and for 2.5.

### PR 6: Component splits (2.7). **Only with the owner's approval.**

Don't start this without asking. When you ask, propose the split for `AlexandriaApp.tsx` first. Leave `ConservatoryConsole.tsx`, `chiptune/page.tsx`, and `chiptune-synth.ts` alone unless the owner asks.

## 4. Checklist for every PR

Before opening a PR, confirm each of these:

- [ ] Every item in the PR's table is done, or listed as deferred with a reason.
- [ ] `npx tsc --noEmit`, `npx next build`, `npm run lint`, and `npm test` all pass. Paste the summary lines into the PR description.
- [ ] Any change to `library-state.json` adds only optional fields, and `normalizeLibraryState` handles them being missing or malformed.
- [ ] No changes to anything section 1 says not to touch.
- [ ] `main` has been merged in, and there are no conflicts.

## 5. Stop and ask instead of improvising

Stop, explain what you found, and wait for the owner when:

- An external API's docs contradict the approach in the fixes doc. This covers the Drive appProperties query and its size limit (1.6), the AIC search filters (1.7), and the CMA type parameter (1.7).
- A fix as written turns out to be wrong once you read the code: the line no longer matches, the premise doesn't hold, or the fix would break another item. Small adjustments are fine (a helper's name, which file a helper lives in, test structure); list each one under "Deviations" in the PR description.
- A fix seems to need a new environment variable, a new runtime dependency, a schema change beyond optional fields, or a change to the sign-in flow.
- The first lint run reports more than 30 errors (see PR 1).
- You find a bug that isn't in the fixes doc. Don't fix it in passing; list it in the PR description under "Found, not fixed."

## 6. Manual checks for the owner

These need a real Google account, Drive, SMTP, and a Kindle address, so they can't be automated. List the relevant ones in each PR description for the owner to run.

**PR 2:**
- Send one book to Kindle only. It arrives, and the "sent" badge appears.
- Send to Kindle and Drive with Drive made to fail (e.g. temporarily point the Books folder at a folder you can't write to). The Kindle email arrives once, the error message says it was emailed, and the book shows as sent without a reload.
- Send an oversized Gutenberg book with Drive on. You get a 413 message that's accurate either way: either it's saved to Drive or it says the save failed.
- Save several books to Drive only. Kindle sends are not blocked afterward.

**PR 3:**
- Save a Cleveland Museum of Art image, an Art Institute of Chicago image, and an Internet Archive MP3 to Drive. Each opens correctly in Drive.
- Save the same item twice. The second save reuses the existing file.
- Save two different works whose titles produce the same filename. Both end up in Drive as separate files.
- A file you saved to Drive before this change is reused rather than duplicated.

**PR 4:**
- Art search with only the Sculpture, Photography, or Drawings & Prints medium selected returns results, and paging past the first page works.
- A LibriVox title search shows the closest title match first.
- Leave the app open for more than an hour, then use it. You stay signed in and API calls succeed.

**PR 5:**
- Normal use (browse, add to and remove from the to-read list, save tastes, deliver) works as before.
- Tap the to-read toggle quickly several times. The final state is correct after a reload.
- Trash `library-state.json` in Drive, then reload the app. It recovers: it rebuilds the state file instead of erroring or reusing the trashed one.

## 7. PR description template

```markdown
## Items
- 1.1 … (done)
- 1.4 … (done)
- 1.5 … (deferred: reason)

## Deviations from CODE_REVIEW_FIXES.md
- …

## Tests
- Added: …
- Results: tsc ✓ · build ✓ · lint ✓ (N warnings) · test ✓ (N passed)

## Manual checks for the owner
- [ ] …

## Found, not fixed
- …
```

After each PR, also give the owner a short plain-language summary in chat: what changed for users, what still needs a manual check, and what's next.
