# Independent M3 review

15 December 2026 · Verified M2 base `3a208e6` · **FAIL — hold the M3 commit**

The direct media proxy enforced visibility in the tests. A second delivery path continued serving withdrawn photographs to fresh anonymous requests. This fails PRD R05 and the privacy exit criterion in ROADMAP.md:5. I reproduced three further integrity and recovery issues. The passing targeted suites do not cover these cases.

References below use **004**, **005** and **006** for the photography, rate and cancellation migrations in `supabase/migrations/20261214000{4,5,6}_*.sql`.

## Findings and required regressions

### M3-R1 · High · Cached public derivative survives withdrawal and deletion

**Evidence.** `next.config.ts:2–7` leaves the Next.js optimizer enabled for local paths. The production configuration allowed query-free local paths matching `**` with a 14,400-second minimum TTL. `src/components/PhotoDisplay.tsx:23–49,73–90` uses the direct proxy, but that choice only controls the application's markup. `src/app/media/[id]/[variant]/route.ts:7–33` rechecks authorization on each proxy read. A framework cache hit avoids that handler entirely. The installed Next 16.5.1 implementation creates an internal request without viewer headers and sets public cache headers on optimized output (`node_modules/next/dist/server/image-optimizer.js:775–795,919`).

I published a synthetic photograph and compared anonymous GETs of the small variant with the framework's 384px rendition of that variant. I warmed the rendition while public, changed visibility to private, then deleted the post. I repeated both reads after each committed action with a Node HTTP client and no browser cache.

| State | Direct media | Framework rendition |
|---|---|---|
| Public | 200, private, no-store | 200 MISS, 9,696 bytes |
| Private | 404, empty | 200 HIT, 9,696 bytes |
| Deleted | 404, empty | 200 HIT, 9,696 bytes |

All three optimized bodies had SHA-256 prefix `41114ac60ccf` and `public, max-age=14400, must-revalidate`. This was a fresh server response after withdrawal. I did not observe disclosure of a never-public original or measure the eventual eviction time.

**Fix before acceptance.** Restrict framework optimization to explicitly safe static assets, or disable it if unused. Exclude every member media path. Invalidate existing cached derivatives and account for already issued cache headers. Test cold and warm requests on all variants after public-to-campus, public-to-private, suspension and deletion. The optimizer must decline member media even while public. Keep the direct route's authorization and no-store assertions.

### M3-R2 · Medium · A deleted permalink can point to a different member's post

**Evidence.** The request supplies the canonical post UUID (`src/app/api/photography/route.ts:42–63`, 004:74–107). Migration 006:2–20,23–38 records cancellation by owner and post. The details route resolves by post ID alone (`src/app/(public)/photos/[id]/page.tsx:14–23`).

Two synthetic accounts reproduced the lifecycle. The first public post returned 200. Owner deletion returned 204 and its link returned 404. A second owner reserved the same identifier with a different caption (200), uploaded and published. The original link now returned 200 with the replacement caption. The original media and engagement were not recovered. The risk is substitution at previously shared links.

**Fix.** Issue permanent post IDs on the server. Store the client retry key separately, scoped to the owner. Alternatively retain non-reusable published identifiers independently of expiring draft cancellation markers. Test different owners, delayed retries, concurrent reuse and reuse after marker expiry. A deleted public permalink must remain unavailable.

### M3-R3 · Medium · Reload loses upload recovery and can duplicate publication

**Evidence.** `src/components/PhotoEditor.tsx:99–120,131–181,187–208` holds the request ID and selection only in component memory. Unmount aborts the request. Only explicit cancellation discards the draft. Quota includes unpublished slots (004:97–105) until deletion or draft collection (006:39–end).

At 390px I interrupted the first PUT after reservation. Retry was available. After reload there were zero retry/cancel controls and the database still charged **5,346,600 bytes** for the unpublished draft. In a second attempt I allowed the publish request to complete upstream (200) but dropped its response. The page offered retry. After reload and resubmission of the same selection and caption, the account had **two published rows and one abandoned draft**, each charged 5,346,600 bytes. Retries using the same ID worked. Reload created a new ID. I removed only the probe's generated posts afterward.

**Fix.** Retain an account-scoped operation identifier across navigation, reconcile publication status before retry, and let the owner list and discard outstanding reservations. Require file re-selection and a content match before resuming a partial set. Avoid storing original bytes or credentials in browser storage. Test reload after a partial upload and a lost successful publish response. Assert a single publication and an accurate quota balance.

### M3-R4 · Medium · Concurrent comments exceed the configured limit

**Evidence.** In 004:215–234 the post lock is shared and the per-member count and insert are separate. Using one synthetic member, I submitted four comments, left the fifth uncommitted in a transaction running as `authenticated` with that member's actual claims, then submitted a sixth through PostgREST. The sixth returned 204. After commit the thread contained six comments within the same minute. Both writers used the ordinary engagement function. This was a rate-limit failure on an accessible post, not unauthorized access.

**Fix.** Serialize the rate decision for the member/post pair or atomically consume a rate allowance. Retain the visibility check. Test overlapping transactions at the boundary, require one rejection, and verify rollback and window expiry. Consider an operation ID for comment retries after a lost response. Likes and bookmarks already use unique pairs.

## Checks that held and limits of the evidence

- **Access and M2.** Direct media was denied before publication, after withdrawal and after deletion. The second viewer's private like, comment and bookmark each returned 403 and the thread was empty. The suite verified cross-owner claim and edit denial, a non-owner delete returning an idempotent 204 without removing the owner's image, isolated saved lists, and loss of saved visibility. Suspension hid the fixture's public media and denied interaction with another post. An additional 61-minute session-age check changed a campus feed lookup from one row to zero and editing returned 403. I reused the verified M2 refresh and recovery evidence for unchanged code. I did not rerun all identity cases.
- **Grants and consistency.** Live catalog checks denied raw image and bookmark reads to anonymous, authenticated and worker roles. Only the worker among these could finish processing. Worker identity reads failed in integration. All six migration digests matched disk. Reservations competing under a 6,000,000-byte test quota admitted exactly one winner. Identical reservations reused slots, changed sizes conflicted and premature publication failed. Stale lease completion failed. Cleanup preserved a referenced object, removed an unreferenced one and reaped a simulated 25-hour draft. The test advances the collector cutoff. No real 24-hour wait, filesystem crash or full-disk simulation was performed.
- **Processing.** `src/server/photo-processing.ts:13–68,74–139` checks the reserved byte count, limits input pixels and dimensions, restricts decoded formats, extracts four numeric fields and re-encodes bounded WebPs. The PUT route caps processing at two per process. Tests rejected short input, equal-length junk and a 5,200 × 5,200 compressed PNG with 422. A real GPS-tagged synthetic JPEG yielded three WebPs without EXIF or IPTC, with only ISO and aperture in returned metadata. No general claim about arbitrary malformed files, XMP, peak native memory or decoder isolation follows from this sample.
- **Resource follow-up.** Client previews are created before the submit-time size/count check (`PhotoEditor.tsx:125–130,229–248,271–284`). Validate before creating blob previews. The reservation rate guard (005:9–23) counts new posts, while repeated failed processing attempts reuse a slot (004:110–124,140–143). Add bounded per-account processing attempts and test fairness under retries. No exhaustion test was run. Interrupted writes can leave partial variants until the age-based collector runs. Add fault injection after each write and around worker completion.
- **Pagination and tests.** The 14-post integration case passed without overlap. The query orders by publication time and UUID, fetches 13, and the UI advances from row 12 (004:188–213, `src/server/photo-data.ts:53–73`). Still test equal timestamps, changes between pages, saved/category filters and a real Older link. The media retry assertion now matches any large variant URL (`e2e/media.spec.ts:85–118`). Bind it to the original image ID. The existing upload interruption case aborts before the worker and retries in the same page. Add actual partial-stream and reload cases.

## Reproduction environment and execution record

The development app and services were already running. Test credentials did not match the default PostgreSQL listener. I left those services running. A temporary launcher outside the repository reused the installed WSL binaries and separate test cluster on 56431–56436. A process-local Node socket mapping redirected the test clients from 55431–55436. I confirmed PostgreSQL reported port 56432, the test database had the six expected migrations, and test storage used `TPC_MEDIA_TEST=1`. The first launcher attempt failed on shell quoting before startup. A temporary shell file resolved it. I reused the existing production build `y-222dmT_XE8jWgaHf5eB`, newer than the changed application sources. No rebuild or full regression suite was requested.

| Check | Observed result |
|---|---|
| `git status --short`, `git rev-parse --short HEAD`, focused `git diff 3a208e6` and inspection of new M3 files | HEAD matched baseline. New migrations, handlers, processing, storage and tests were untracked. |
| `npm.cmd test -- photography` | Incorrect filter combined with the script's existing tests argument. Six unit cases passed but Vitest also attempted the Node and Playwright files, causing two collection failures. Superseded by the runner-specific commands below. |
| `node node_modules/vitest/vitest.mjs run tests/photography.test.ts` | 1/1 passed. |
| `node --test integration/photography.test.mjs` | Five scenarios plus parent passed, 6/6 reported. Real PostgreSQL, Supabase Auth, PostgREST, Mailpit and private test objects. |
| `npm.cmd run test:e2e -- e2e/photography.spec.ts --project=phone --output=test-results/tpc-review-1797347792734` | 3/3 passed, production Chromium 390 × 844. |
| Inline Node, PostgreSQL and Playwright lifecycle probes on loopback port 3164 | Reproduced R1–R4 and checked private engagement, aged sessions, grants and migration digests. |
| `npm.cmd audit --omit=dev --audit-level=high --fetch-retries=0` and `git diff --check` | Zero known production dependency vulnerabilities reported. Tracked whitespace check passed. |

The alternate test stack shut down with exit 0. The original app and services remained listening. Synthetic test accounts, normal test artifacts and pending object cleanup may remain in the isolated environment. No application code, index, commit, push or deployment changes. Re-run the focused reproductions after fixes, then run full M2/M3 regression and hosted CI before acceptance.
