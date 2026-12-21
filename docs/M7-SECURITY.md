# M7A security review and hardening

21 December 2026. Baseline `09e93c7`; local branch `feature/m7-hardening`. Scope is the M4–M6 additions and their M2–M3 dependencies. Previously verified M1–M3 controls were reused where unchanged. The review inspected the actual RPC definitions, role grants, server actions, media routes, CSV route, homepage reads, Next configuration and CI workflow. No critical or high M4–M6 vulnerability was confirmed. The changes remain uncommitted.

## Demonstrated findings and fixes

| Priority | Finding and evidence | Correction |
| --- | --- | --- |
| Medium | M5 moderation accepted `restore` for *any* resolved report. A dismissed report could clear a different report's hide on the same photograph. The new real-service assertion expected HTTP 400 and received 204 before correction. | Migrations 016–017 keep the original procedure in an inaccessible schema and authorize restore only when the latest hide for that exact photograph or comment belongs to that report. The action locks the report and content row, then checks the audit decision using a fresh snapshot after a concurrent writer finishes. The committee control is shown only for eligible reports. Direct calls to the legacy procedure are unavailable. |
| Medium operational | `src/server/access.ts` fixed Auth and PostgREST to local ports. A nonlocal application could not select its actual identity and data services. | Server-only `TPC_AUTH_URL` and `TPC_DATA_URL` configure service bases, including proxy paths. A nonlocal app origin requires explicit URLs; remote cleartext, URL credentials, query strings and fragments are rejected. Loopback defaults preserve isolated tests. No production service or key was configured. |

## Reviewed boundaries

- **Contests:** Non-blind judging uses a separately supplied name only with entrant consent; absent consent and legacy entries remain anonymous. The judging mode locks after any submission. Blind judge projections omit identity and captions. Judge media and sanitized variants are scoped to assigned eligible judges; originals are not routed. Existing direct-RPC and phone tests passed.
- **Administration and media:** President, Secretary and Treasurer share the database permission predicate. Moderation and editorial writes check active membership, ownership or office authority. Public feature, event poster and gallery projections recheck consent, active ownership, visibility and moderation. Both media proxies authorize before and after storage reads and return `private, no-store`; the Next optimizer remains disabled. An already downloaded image cannot be recalled.
- **Events:** An event-row write lock serializes capacity, FIFO promotion, registration and deadline decisions. Direct anonymous/member event projections omit attendees and audit data. Committee-only exports are authorized again in PostgreSQL and the HTTP route, audited, `private, no-store`, and exclude email. CSV cells escape quotes and prefix spreadsheet formula triggers. The applicable real-service and phone tests passed.
- **Authentication and grants:** M2 eligibility, expiry, suspension, logout and last-admin rules were unchanged. A live catalog check found all 17 competition/editorial/event tables have RLS enabled and no anonymous or authenticated table `SELECT` grant. Internal M4–M6 functions have no effective browser access through their schemas. The new legacy editorial functions have neither browser grants nor public-schema exposure. The tracked-file scan found no local credential files, generated build artifacts, private-key markers, service-role assignments or JWT-shaped values in 169 tracked files. This pattern scan is not a proof that all secrets are absent.

## Verification

| Command or probe | Result |
| --- | --- |
| Baseline `node --test --test-concurrency=1 integration/contests.test.mjs integration/events.test.mjs integration/photography.test.mjs` | 24/24 before changes. |
| New moderation regression before fix | Failed as intended: dismissed-report restore returned 204, expected 400. |
| `npm.cmd run local:test` | Applied migrations 016 and 017 to the isolated test database. Existing 15 migration checksums accepted. |
| `node --test integration/photography.test.mjs` | 11/11 after correction, including direct denial, queue projection and concurrent hide/restore. An intermediate run failed because the test assumed a resolved report stayed on page zero in an accumulated test database; the test now follows queue pagination. |
| `npm.cmd test -- --run tests/service-endpoints.test.ts` | 3/3, including nonlocal configuration and unsafe URL rejection. |
| `node --test integration/contests.test.mjs integration/events.test.mjs integration/photography.test.mjs` | 24/24 after endpoint change. |
| `npm.cmd run build` | Passed. All application routes remained dynamic except the framework 404. |
| Focused phone browser: `npm.cmd run test:e2e -- e2e/editorial.spec.ts e2e/contests.spec.ts e2e/events.spec.ts --project=phone --output=test-results/m7a-targeted` | 3/4. Contest, event and announcement flows passed. Creator moderation test lost its report from page zero when it became resolved among accumulated reports. |
| `npm.cmd run test:e2e -- e2e/editorial.spec.ts --grep "creator consent" --project=phone --output=test-results/m7a-editorial-recheck` | 1/1 after following pagination. Four unique phone cases passed across the two focused runs. |

Full unit, integration and four-viewport browser regression is reserved for hosted CI as requested. No hosted CI was run for the uncommitted branch.

## Remaining risks and production blockers

- Production still needs an approved Auth/PostgREST gateway, its API-key convention, managed database, replaceable durable media storage, distributed OTP abuse controls, TLS, backup/restore exercise and operational monitoring. The current local stack uses loopback ports and `.tpc` filesystem objects, and the media worker DB connection is local-only. A configured service URL alone does not make this deployable. No infrastructure or credentials were provisioned.
- `competition.guard_judging_mode()` retains a default execute grant visible in the catalog. The competition schema denies browser usage, and a trigger function cannot be invoked as an ordinary RPC; no access bypass was demonstrated. Revoke the redundant grant in a later forward migration.
- An already downloaded private image, contest copy or CSV cannot be remotely revoked. Governance for real student data, retention and faculty eligibility remains pending.

For local verification, start `npm.cmd run local:test`, run targeted checks, then `npm.cmd run local:stop`. Apply migrations forward; if a rollback is needed, restore a matching isolated database and object-store backup together or write a corrective migration. Before release, inspect hosted CI's complete regression, run a staging restore drill and verify configured HTTPS services without real identities in test logs.
