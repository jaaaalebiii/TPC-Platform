# M2 final independent re-verification

14 December 2026 · Windows, Ubuntu WSL 2 · Working tree based on `3d98ad0`

**CONDITIONAL PASS.** All four findings in [M2-REVIEW.md](M2-REVIEW.md) are closed for the isolated local implementation. The access and direct API denial checks in [ROADMAP.md](ROADMAP.md#delivery-milestones) passed. I found no regression in the exercised workflows. The remaining milestone condition is hosted Linux CI, explicitly left as a pre-commit gate in [M2-REMEDIATION.md](M2-REMEDIATION.md#rollback-and-follow-up). No Git remote was configured and no hosted run for this tree was available.

**Decision.** Hold the M2 milestone commit pending that result. M3 design and isolated synthetic development can begin. Defer integration into the accepted baseline until the gate clears. This review does not approve real uploads or production access.

## Findings verified

Line references to migration 003 below refer to `supabase/migrations/202612140003_m2_remediation.sql`. I inspected the earlier migrations, the effective replacement functions, server calls and test assertions, then checked the running database independently.

### M2-R1 — Refreshed credentials and session age · Closed

- Migration 003 lines 14–24 enforce a strict one-hour limit from provider session creation at statement time. The same check retains the user/session match, active membership, membership cutoff, provider eligibility, optional session end, JWT expiry and OTP method. `src/server/access.ts:42–68` verifies the provider identity against the membership row. `src/server/actions.ts:74–85` limits the HTTP-only cookie lifetime.
- `integration/identity.test.mjs:327–359` verified an initially readable membership, aged the synthetic session to 61 minutes and observed no membership. Auth still issued a refreshed token with HTTP 200. That token returned zero membership rows and the profile insert was denied. This directly reverses the original observation at the protected data boundary. Provider expiry and logout also removed access with previously issued tokens.
- The suite advances the stored creation timestamp into the past. It does not require waiting an hour or disabling token validation.

### M2-R2 — Provider eligibility, concurrency and recovery · Closed

- Migration 003 lines 2–30 and 34–58 share account eligibility across actor, profile visibility and governance checks. Statement triggers serialize relevant provider and membership changes by writing the same governance row. Lines 66–85 and 121–134 check for another eligible administrator and recheck caller authority after locking. The historical count alone cannot authorize removal.
- `integration/identity.test.mjs:284–326,360–end` exercised two healthy simultaneous demotions. Exactly one succeeded (204), one failed (400) and one administrator remained. Rejected final suspension and demotion left the audit count unchanged. With an uncommitted provider ban, the test observed at least one membership operation waiting on a PostgreSQL lock. After commit both the remaining administrator's demotion and suspension returned 400.
- I independently used transaction savepoints on the sole eligible synthetic office bearer. Soft deletion, removal of email confirmation and a future ban each changed both `internal.active_member` and `internal.eligible_admin_exists` to false. A past ban left both true. Each case and the enclosing transaction were rolled back.
- Migration 003 lines 87–119 restrict initial appointment and recovery. The suite rejected bootstrap after appointment, recovery while an eligible officer existed, a banned replacement and repeat recovery. During full provider lockout the owner recovered an active student. The committed event matched the replacement, recovery action, null application actor, database principal, incident reference and new secretary title. The earlier session was denied directory access and fresh OTP authentication succeeded.
- Independent privilege queries found no bootstrap or recovery execute grant for `anon`, `authenticated`, `authenticator` or `supabase_auth_admin`. None had table-level member UPDATE or audit INSERT. The initial appointment eligibility condition was inspected in SQL. This existing database did not replay a first-ever appointment.
- External revocation can still remove the last eligible officer. The tested recovery path preserves that revocation. It records the database principal, so the incident record must identify the human operator. Restoration of an old officer's eligibility can reactivate the retained title.

### M2-R3 — Public profile projection · Closed

- Migration 003 lines 135–147 replace broad grants with explicit columns and scope the owner RPC to the live actor. `src/server/access.ts:69–99` separates owner editing from viewer reads. `src/server/actions.ts:104–127` checks creation status or the affected count for edits.
- Independent catalog queries found exactly six selectable profile fields for both viewer roles — username, display_name, bio, interests, instagram and website. The four roles checked above had neither table-wide profile SELECT nor ID INSERT permission.
- `integration/identity.test.mjs:149–260` checked the response keys, denied wildcard reads, ID filtering, visibility selection and supplied IDs, and verified owner-only visibility. Cross-owner edits left the original bio unchanged. Private, campus, public and withdrawn visibility, duplicate username and unsafe link cases passed. The browser also verified anonymous 404 → 200 → 404 and absence of the email from the published response.

### M2-R4 — Untrusted request origins · Closed

- `src/server/action-origin.ts:4–16` compares the supplied Origin to the configured canonical origin and requires HTTPS outside local HTTP loopback. Cookie security derives from that configuration. Login, logout, profile and member actions invoke the guard first at `src/server/actions.ts:29,91,105,130`. Playwright supplies the expected origin in `e2e/server.ts:29`.
- `e2e/identity.spec.ts:6–69` replayed a captured signed-in profile submission with a different origin, same host with wrong scheme, literal null, absent Origin and a different origin paired with its matching forwarded host. Each rejected request returned 500 and the owner API still showed no profile. The same form with the trusted origin persisted the expected profile. Four projects exercised 20 negative cases and four positive controls. Expected rejection logs occurred. Status alone would not establish success.
- The replay covered profile creation. Other actions were checked for the shared guard in source. A deployed proxy and external HTTPS were outside this local run.

## Execution record

Node 22.17.1, npm 10.9.2, Next 16.5.1. Existing dependencies and isolated synthetic test cluster. No production data, mock identity service or remote deployment.

| Command or independent check | Result |
|---|---|
| `git status --short`, `git rev-parse --short HEAD`, `git remote -v`, `git diff --check` | Reviewed modified and untracked M2 files. No remote. Tracked whitespace check exited 0 with line-ending warnings. |
| `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` | All exited 0. Vitest 5/5 across two files. |
| `npm.cmd run build` | Exit 0. All application paths, including the username route, reported dynamic rendering. |
| `npm.cmd run local:test` | Initial sandbox attempt stopped at PostgreSQL startup. Permitted WSL retry reached readiness for PostgreSQL, Supabase Auth, PostgREST and Mailpit. |
| `npm.cmd run test:integration` | Initial sandbox loopback connection timed out before any scenario. Permitted retry exited 0 with 10/10 reported, nine real-service scenarios plus the parent, zero skipped or cancelled. |
| `npm.cmd run test:e2e -- --output test-results/m2-final-review-1797269453173` | Exit 0. 64/64 passed in 1.4 minutes with two workers. Chromium at 320, 390, 768 and 1440px. Local .last-run.json recorded passed and no failed IDs. |
| Inline Node PostgreSQL checks using `database(true)` | All three recorded migration digests matched local SHA-256. Privilege, column and provider-state assertions above passed. No supplemental transaction committed. |
| `npm.cmd audit --audit-level=high --fetch-retries=0` | Exit 0, zero known vulnerabilities reported. |
| `npm.cmd run local:stop` | Launcher exited 0. No Windows listeners remained on 3100 or 55431–55436. |

## Regression scope and limits

The full browser run retained 52 earlier cases plus 12 identity cases. I compared the route and shell test changes against M1. Protected navigation now uses a genuine administrator session. The three implemented forms have positive control assertions, with the no-form check retained elsewhere. The obsolete role switch is explicitly absent. Existing route, keyboard, history, image retry, contrast, overflow and axe assertions remain. Identity tests also exercised resend, onboarding, edit persistence, student denial, session replay, suspension and restoration, cache headers and anonymous HTML/RSC directory confidentiality. No skipped suite or weakened denial assertion was identified.

These results cover the current local stack. They do not establish a fresh hosted migration, physical-device behavior, real mail delivery, production abuse resistance or future media authorization. The suite creates synthetic fixtures in its designated test database. Only this report was added to the project by the reviewer. No application code, staging, commit or deployment changes were made.
