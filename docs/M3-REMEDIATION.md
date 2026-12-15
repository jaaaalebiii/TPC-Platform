
# M3 review remediation

15 December 2026 · Local synthetic verification · Baseline `3a208e6`

| Finding | Remediation and regression coverage |
|---|---|
| R1 — Media privacy | Disabled the Next image optimizer globally and set both optimizer allowlists empty. The build removed existing `.next/cache/images` and `.next/dev/cache/images` directories. Direct media still checks current authorization before and after reading private objects and returns `private, no-store`. Chromium exercises three variants at the same URL and at fresh request URLs while public, after campus/private withdrawal, during suspension, after restoration and after deletion. The optimizer responds 404 at every stage. The gallery retry test also binds the retried path to the original image. |
| R2 — Permalink integrity | PostgreSQL assigns post UUIDs and retains a unique ledger entry after deletion or expiry. The retry key is scoped to its owner. Existing rows keep their links, and migration imports still-recorded legacy cancellations. Real-service tests overlap same-owner reservations, try cross-owner reuse and replacement, race cancellation and reservation, and retry after the old marker lifetime. Legacy IDs purged before migration cannot be reconstructed. |
| R3 — Upload recovery | Browser storage holds operation keys scoped to the signed-in account. PostgreSQL owns the draft details, slot state and SHA-256 bindings. Reload lists drafts and reconciles tracked publications. Incomplete sets require the original files in order. The worker verifies the hashes against received bytes. Draft discard cannot delete a published post and releases reservation bytes immediately. Chromium truncates a real PUT after an earlier slot succeeds, reloads, rejects a reordered set, resumes only the pending slot and drops the successful publish response. It then verifies one post and the exact quota charge. |
| R4 — Comment throttling | A database guard row serializes writes per member and post before a rolling five-per-minute check. Integration holds open the fifth write while the concurrent caller waits. It tests rejection after commit, acceptance after rollback, and expiry using an aged database timestamp. Visibility and authorization checks remain in the engagement RPC. |

Preview validation checks file count, size, type signature, still-image dimensions and browser decoding before issuing blob URLs. PostgreSQL limits each account to 12 new processing claims per one-minute window across all slots, including failed attempts. Ready-slot status checks consume no allowance. Fault injection wraps the actual storage and database boundary, covering partial writes at each variant, a failure before database completion, and a lost worker response after commit. The worker removes partial objects only when the database confirms their keys are unused. Scheduled cleanup handles unreachable storage and interrupted processes.

## Verification

- `npm.cmd run local:test` applied migrations 007 and 008 to the isolated local database.
- `node --test integration/photography.test.mjs` passed all nine scenarios plus the parent (10/10) against real services.
- The first focused Chromium run found three issues in the new test harness. The route did not expose a browser File as Playwright request bytes, a generic alert locator matched Next's announcer, and a legacy private-state assertion landed after restoration. The tests now send a shortened fixture to the actual worker, scope alerts to the upload form and check privacy at each transition.
- The next run confirmed recovery and preview/cancellation. The privacy case exposed a test assumption about token reuse after restoration. The final test asserts that the old token is rejected and obtains a fresh OTP session for deletion.
- An intermediate full Chromium run passed 72/76. The four navigation cases detected a POST while loading the Upload page. Status and draft listing now use an authenticated, private, no-store GET. The no-write assertion stayed in place.
- `npm.cmd test` passed 6/6. `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run build` and `git diff --check` passed.
- `npm.cmd run test:integration` passed 20/20, which includes 18 real-service scenarios and their two parent tests.
- `npm.cmd run test:e2e -- --output=test-results/m3-remediation-verified` passed 76/76 in 1.8 minutes against the final production build. Chromium covered the 1440px, 768px, 390px and 320px layouts. Hosted CI was outside this local run.

## Rollout and limits

Stop any old Next processes before starting the remediated build. The npm build/start/dev hooks purge only the two local optimizer directories. Purge any external caches containing legacy derivatives separately, if present. The application cannot invalidate copies already retained in browsers, proxies or user downloads. A response already in flight may complete. Keep the ledger when restoring or moving the database to preserve permalink history. Legacy unprocessed slots without hashes must be discarded before starting a new upload. Storage tests use fault injection and local files, with no simulated host crash or full disk.

Use a synthetic owner and anonymous session to confirm an optimizer request is declined even for public content, change the post to private, then reload its direct media URL anonymously. Interrupt a two-file upload, reload Upload, reselect the original files and confirm the same post publishes once. For rollback, preserve both the database and private objects and use a forward repair. An old build would reintroduce the optimizer path.
