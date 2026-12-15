# Independent M3 remediation verification

15 December 2026 · M2 baseline `3a208e6` · **PASS for the focused review**

All four findings in [M3-REVIEW.md](M3-REVIEW.md) are closed for the implementation tested. **M3 is ready to commit for hosted CI.** Require the full regression result before merge. No claim of deployment readiness.

## Evidence by finding

### R1 · High · Previously cached media — closed

The repository browser test at `e2e/photography.spec.ts:443–end` checks repeated and fresh URLs with optimization already disabled. I also reproduced the original cache hit across a server restart using a disposable copy of the built application. I used the original synthetic Wind photograph, a public post and a 384px rendition of the small variant. Requests came from an anonymous Node client. The cache was deliberately left in place across the configuration change.

| Stage | Direct media | Same optimizer URL |
|---|---|---|
| Legacy default image settings, first request | 200 | 200 MISS, JPEG |
| Legacy repeat | 200 | 200 HIT, JPEG |
| Final project configuration, public | 200 | 404 HTML |
| Owner changed visibility to private | 404 | 404 HTML |
| Owner deleted post | 404 | 404 HTML |

The legacy hit matched the original review exactly — 9,696 bytes, SHA-256 prefix `41114ac60ccf`, public max-age 14,400 seconds. One disk cache key existed before restart. The final 404s had private, no-store headers. Their Next cache HIT header referred to the HTML error page, not an image. I separately ran the actual purge script in the disposable directory. Both image cache directories disappeared and an adjacent control file survived.

An initial custom-server comparison omitted the project's configuration file and kept serving the legacy result. I repeated with the exact `next.config.ts` in the copied project root. An intermediate harness waited twice for an already stopped child. The corrected comparison exited 0 and its results are above. The ordinary production launcher also passed the repository tests. No live application configuration was changed.

`next.config.ts:6` disables optimization. The compiled config retains only framework static media patterns and no remote patterns. `package.json:8–13` runs `scripts/purge-image-cache.mjs:5–22` before dev, build and start. The browser regression covered small, medium and large paths through campus/private withdrawal, suspension, restoration and deletion. The pre-suspension session was rejected. Previously delivered copies and independent external caches remain outside server control. Follow the purge guidance in [M3-REMEDIATION.md](M3-REMEDIATION.md) if any old distribution exists.

### R2 · Medium · Permanent post identity — closed

`supabase/migrations/202612150007_photo_remediation.sql:1–22,60–106,119–151` separates owner-scoped operations from server-generated post IDs. A unique ledger retains allocated IDs after post removal. The collector deletes expired drafts without freeing those identifiers.

- `integration/photography.test.mjs:101–169` checked concurrent retries, distinct owners, cancellation versus reservation, a closed operation aged 25 hours, and discard after publication.
- I additionally reused a deleted post's UUID as the operation key in three simultaneous reservations across two accounts. The same-owner pair converged. The other owner received a distinct ID. Neither equaled the retired ID. After publishing the replacement, the old permalink returned 404 and the replacement returned 200.
- Preserve the ledger with backups. Historical identifiers already lost before the migration cannot be reconstructed.

### R3 · Medium · Reload, lost acknowledgement and quota — closed

`src/components/PhotoEditor.tsx:139–170,209–290,308–332` reconciles account-scoped operation keys with server state, checks the ordered file hashes, skips ready slots and distinguishes discard from deletion. Migration 008 qualifies the owner-scoped operation lookup. `src/server/photo-processing.ts:45–51` checks received bytes against the reservation.

I reran the original single-file case at 390px. After aborting the first PUT and reloading, both retry and cancel were visible and the caption survived. Another signed-in member's operation lookup returned an empty list. PostgreSQL showed one unpublished row charged 5,346,600 bytes. After retry I dropped the successful HTTP 200 publish response. Reload offered the existing published post, with no retry button. Its URL matched the reservation. The database contained exactly one published row charged the same 5,346,600 bytes. Deleting it left zero slots.

The two-file case in `e2e/photography.spec.ts:23–150` sent a short second body to the actual worker, checked the 422 response and persisted ready/pending states, rejected reversed files and required three PUT attempts total. It checked a single publication with the exact combined charge after a lost response. Lines 205–299 additionally verified invalid previews and zero slots after cancellation.

### R4 · Medium · Atomic comment throttling — closed

Migration 007 lines 171–207 serialize the per-member, per-post decision before counting the rolling minute. `integration/photography.test.mjs:433–494` held a fifth comment open using real authenticated claims and observed a competing PostgREST request waiting in PostgreSQL. Rollback let the waiter succeed. Commit rejected the sixth with SQLSTATE 54000 and left five comments. Aging the rows by 61 seconds allowed another comment.

## Processing and partial storage failures

- Migration 007 lines 34–44 and 153–169 count new processing claims per account. The integration test verified denial after 12 claims, separate-account access and window expiry. I also sent a successful PUT and eleven truncated PUTs across three slots of one account. The truncated bodies returned 422. Two concurrent new attempts then returned 429 each, while the ready slot returned 200. Discard removed every slot.
- `src/server/photo-storage.mjs:89–138` releases unsuccessful leases and checks database references before removing objects. `integration/photography.test.mjs:495–603` injected partial writes at each variant and failure before completion. The tests checked every file was absent and the slot remained retryable. A dropped post-commit response preserved all three readable variants, one charge and a publishable ready slot. These are real filesystem/database checks with injected failures. No machine crash or full disk was simulated.

## Execution record

Reused production build `q5ZGSp1o86t96Pz-8rz5Z`. The default ports were occupied on entry. The separate WSL test cluster ran on 56431–56436 using the previous review's temporary loopback mapping, test credentials and test object namespace. PostgreSQL reported 56432 and all eight migration SHA-256 digests matched the working tree. No fresh migration replay was needed.

| Command or check | Result |
|---|---|
| `node node_modules/vitest/vitest.mjs run tests/photography.test.ts` | 1/1 passed |
| `node --test integration/photography.test.mjs` | 10/10 reported, nine scenarios plus parent, no skips |
| `npm.cmd run test:e2e -- e2e/photography.spec.ts e2e/media.spec.ts --project=phone --grep "multiple upload\|reserved upload\|oversized-decoded\|gallery recovery" --output=test-results/tpc-final-1797358436949` | 4/4 passed, 390 × 844 Chromium, 15.2 seconds. The table escapes the regex separators. |
| Supplemental Node, Playwright and SQL checks on loopback port 3164 | Warm transition, scoped purge, concurrent permalink reuse, single-file recovery, quota and HTTP claim limit passed |
| `git -c core.safecrlf=false diff --check` | Passed for tracked changes |

The isolated launcher stopped with exit 0. Review-created posts were removed, including two left by the intermediate launcher. Synthetic test identities, ledger history and ordinary deferred cleanup remain. The default development listeners seen on entry were absent at the final check. I did not issue a stop command to that stack or establish why it went offline. Full regression execution remains with hosted CI. No application code, staging, commit, push or deployment changes.
