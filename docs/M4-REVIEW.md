# Independent M4 review

17 December 2026. Baseline and current HEAD: `a62485f`. Reviewed the uncommitted M4 implementation, including its untracked source, migrations and tests. **Verdict: FAIL — one Medium privacy regression requires correction before milestone acceptance or commit.** No Critical or High defect was confirmed. This is a focused review, not a repeated M2/M3 audit or live-deployment approval.

## Finding M4-R1 — Medium: non-blind judging bypasses private-profile visibility

**Evidence:** `supabase/migrations/202612150011_contest_access.sql:50` returns `p.display_name` whenever the contest is non-blind and the entrant is active. The security-definer query joins profiles at line 53 without enforcing profile visibility. An assigned judge therefore receives a private profile field that the normal profile API denies. This conflicts with the existing owner-only private-profile boundary in `docs/SECURITY.md:14`.

Non-blind judging legitimately permits identifying contest information, but there is no documented exception authorizing reuse of private profile fields. The entrant-facing details (`src/components/ContestPages.tsx:124`) do not disclose the judging mode. The upload explanation (`src/components/ContestStudent.tsx:284`) promises sanitized judging copies; its separate checkbox concerns the public results gallery, not disclosure of a private profile identity to judges. Merely disabling blind judging as an administrator is insufficient evidence of entrant consent to override that privacy setting.

**Real-service reproduction:**

1. Create separate synthetic entrant and assigned judge accounts using real local OTP. Give the entrant a private profile with display name `Synthetic private identity M4`.
2. Create and schedule a campus contest with `blind: false`; assign the judge. Open the synthetic submission window, reserve and persist a valid image, close the window, and start judging. Clock adjustments used owner SQL only to advance this test fixture; actor requests used their real bearer sessions.
3. As the judge, request `profiles?select=display_name&username=eq.<entrant username>`: response `[]`.
4. As the same judge, call `contest_view` with `area: "student"` and the contest ID: `judging[0].photographer` is `Synthetic private identity M4`.

Observed synthetic contest: `9ff8e439-ec44-44a0-81f0-d3b1468a8405`. The local probe asserted both results. The issue does **not** expose originals or break the tested blind-mode projection; its scope is private-profile identity disclosure to assigned judges in non-blind contests.

**Required remediation:** preserve profile visibility when projecting photographer information. If a contest requires identity independently of profile visibility, define and disclose a separate contest identity policy, collect the necessary explicit consent, and use that scoped data rather than silently overriding private profiles. Show the judging mode before submission. Add direct-RPC regression cases for private, campus and public profiles in both judging modes, including a negative assertion on the private display name.

## Verified boundaries

| Priority | Independent evidence and result |
| --- | --- |
| Deadlines and concurrent limits | M4 integration passed concurrent per-member reservation limits and a request demonstrably blocked on the contest lock until after closing. Late worker completion failed and removed its objects. Locks and post-lock clock decisions are in migration 009:132 and migration 010:100,177; finish checks are in migration 011:123. An additional cross-contest quota race allowed exactly one of two reservations when their combined cost exceeded the allowance. |
| Originals, judging media and caching | Production-mode browser scenario verified byte-identical private original retention, anonymous/entrant denial of judge media, denial of an original route, sanitized WebP without EXIF/XMP, `private, no-store`, and optimizer rejection. The media route checks authorization before and after storage reads (`src/app/contest-media/[purpose]/[id]/route.ts:26`). Original keys are not accepted as HTTP route purposes. |
| Blind projection and assignment | Supplied real-service assertions reject unrelated judges, forged judge identity and self-scoring; exclude captions, names, profile IDs, usernames and source hashes from blind responses; and keep other judges' notes private. No additional blind-mode identity leak was reproduced. R1 concerns the alternate non-blind path. |
| Scoring, freeze and publication | Tested weighted totals of 80, incomplete-card rejection, bounds, stale-version rejection, matching retries, frozen rubric/roster, duplicate tie-member rejection, explicit audited tie resolution, and concurrent publication producing one publication audit event. Independent entrant-admin probe received 403 for resolving its own tie; approval remained blocked. Relevant logic: migration 010:2,145,188,217. |
| Consent | Browser flow warmed the published gallery URL, withdrew consent, then observed 404 from that URL while the published rank remained. Judge media also became unavailable after publication. |
| Upload validation and retry limits | Independent production HTTP probes returned 403 for an untrusted Origin, 422 for malformed bytes, a 10,001-pixel-wide decoded image and a hash mismatch; twelve processing attempts were counted and the thirteenth returned 429. No file became ready. Shared validation is in `src/server/photo-processing.ts:17`; contest encoding starts at line 169. |
| Partial writes and recovery | Injected an error after writing the original through the real filesystem adapter. Both original and large objects were removed, the reservation stayed pending, and a new lease completed successfully. Browser lost-response/reload recovery passed. M3 storage failure and ambiguous-commit regressions also passed through the refactored shared persistence path (`src/server/photo-storage.mjs:137`). |
| Suspension and M2/M3 | A suspended assigned judge received 403 for student projection and scoring and no media grant. Incomplete approval was denied. Unsuspension did not revive the old session: fresh OTP was required. Existing M3 integration scenarios passed, including permalink integrity, private engagement, quota, expiry, suspension, concurrent comments and processing throttling. R1 is the confirmed exception to preservation of the earlier privacy guarantees. |

## Commands actually executed

The normal `npm.cmd run local:test` startup failed because the development cluster already occupied the fixed ports; an elevated retry reported PostgreSQL could not start. A read-only identity check confirmed that running cluster was **local**, not **test**. No tests were redirected into it.

Temporary ignored harness files under `.tpc/m4-review-run/` ran the existing isolated test cluster on ports 56431–56436, preserving the development cluster on 55431–55436. `local.mjs`/`stack.sh` copies changed only harness paths and ports. `ports.mjs` remapped loopback connections and fetches; no credentials were printed or application code changed. For service-dependent commands below, PowerShell set:

```powershell
$env:NODE_OPTIONS='--import=file:///C:/Users/HP/Documents/TPC-Platform/.tpc/m4-review-run/ports.mjs'
```

| Command | Actual result |
| --- | --- |
| `node .tpc/m4-review-run/local.mjs test` | Ready; all 11 existing migration checksums accepted. This was not a fresh migration replay. |
| `node --test integration/contests.test.mjs` | PASS: five scenarios plus parent, 6 reported tests. |
| `npm.cmd run test:e2e -- e2e/contests.spec.ts --project=phone --output=test-results/m4-independent-review-rerun` | PASS: 1/1 at 390px against the existing production build. Includes real uploads, two judges, axe checks and consent revocation. |
| `npx.cmd vitest run --dir tests tests/photography.test.ts` | PASS: 1/1 targeted validation unit test. |
| `node .tpc/m4-review-run/probes.mjs` | PASS: cross-contest quota race, partial original-write cleanup/retry, suspended-judge denial and entrant-admin tie conflict assertions. |
| `node --test --test-name-pattern='^photography integrates PostgreSQL ACLs, quotas and isolated local objects$|failed storage writes and ambiguous commits' integration/photography.test.mjs` | PASS: **all nine photography scenarios plus parent**, 10 reported tests. The intended storage-only filter selected the whole parent suite under this runner; this broader execution is explicitly reported. No full platform regression was run. |
| `node .tpc/m4-review-run/http.mjs` | PASS: production HTTP origin, malformed/oversized/hash validation and failed-processing throttle assertions. |
| `node .tpc/m4-review-run/private-profile.mjs` | Confirmed R1: denied normal profile read but successful private-name disclosure through judging. Probe exited 0 because it asserts the defect. |
| `git diff --check` | PASS; Git emitted existing LF/CRLF conversion warnings. |

The first browser attempt failed in temporary port instrumentation (`Cannot convert object to primitive value`); correcting that harness produced the passing rerun. Early custom probe attempts also stopped on harness handling of empty successful responses, a deliberately revoked session reused after unsuspension, and an ID-column filter prohibited by M2. These were corrected in the harness, not application code. They are not counted as application failures or silently counted as passes.

The production build's `BUILD_ID` timestamp was 16 December 2026 00:14:56 local, later than every changed/untracked source file checked. It was reused to avoid an unnecessary build; this is a freshness check, not a reproducible build attestation. Build, lint, full typecheck, full identity suite and full multi-viewport regression were not rerun. Hosted CI remains responsible for those gates.

## Coverage assessment and limits

The new integration tests make meaningful assertions rather than merely exercising endpoints. Their five subtests intentionally share lifecycle fixtures; individual subtests are not independent. Both supplied contest suites create public profiles (`integration/contests.test.mjs:35`, `e2e/contests.spec.ts:18`) and primarily exercise blind judging, which explains the missed private-profile path. Changes to the original route assertions replace obsolete static contest expectations; no arbitrary assertion removal or skipped security test was found in the inspected diff.

Promote the independent quota, partial-original-write, suspension and HTTP abuse probes into durable regression tests. Add simultaneous overall-capacity submissions by different entrants, score-update versus approval races, consent changes during media reads, and non-blind privacy cases. The shared M3 processing protections remain intact in the inspected refactor, but this review did not load-test decoder memory or distributed processing. Human judging usability, recognizable visual identities, institutional faculty eligibility, conflicts beyond self-entry, retention, backup restoration and multi-instance storage remain outside the demonstrated local checks.

Two observations require policy clarity rather than invented defects: previously completed scorecards remain in the ranking when their judge is later suspended (observed totals 80, missing 0), and the contest allowance counts contest files separately from the photography allowance despite using the same configured limit (migration 010:102 versus migration 007:92). Neither is reported as a proven violation of an approved M4 policy. Document these semantics before live use.

## Prioritized disposition

1. **Before acceptance/commit:** fix M4-R1 and add the direct non-blind/private-profile regression. Re-run that regression and the targeted contest flow.
2. **Before merge/release:** obtain hosted CI's complete applicable regression, build, typecheck and lint results. This review does not substitute for those gates.
3. **Before real-user launch:** settle the documented eligibility, identity disclosure, historical-score, storage-budget and retention policies; complete operational/manual acceptance.

M4 is **not commit-ready as milestone-complete** until R1 is resolved. No application code, dependencies or tracked tests were modified, and no commit, push or deployment was performed. Synthetic probe fixtures remain only in the isolated test environment; the temporary quota change was restored.
