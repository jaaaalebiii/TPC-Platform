# M2 independent adversarial review

14 December 2026 · Windows, Ubuntu WSL 2 and isolated synthetic accounts

## Verdict

**Changes required before the milestone commit or M3 integration.** I found two demonstrated medium-severity control gaps and two low-severity hardening findings. I found no demonstrated unauthenticated access, cross-owner private profile read or unauthorized role escalation. The milestone's code and migrations were reviewed in the working tree based on M1 commit `3d98ad0`. The review changes only this report.

## Demonstrated findings

### M2-R1 · Medium · API session age can exceed the one-hour application session

`src/server/actions.ts:77–83` caps the browser cookie and the application discards refresh tokens. `scripts/stack.sh:49` sets a one-hour JWT lifetime. There is no equivalent absolute age limit on the protected API. `supabase/migrations/202612140001_identity.sql:65–74` checks the current JWT expiry and optional provider session end, then checks whether the session was created after the membership cutoff. It does not limit the age of a regular session.

I verified a new synthetic account through Mailpit. To avoid a two-hour wait, I aged its provider session's creation timestamp by two hours. The standard Auth refresh returned HTTP 200. PostgREST then returned HTTP 200 with one allowed membership row for the refreshed session. I signed out that session afterward. This demonstrates a difference between the browser cookie lifetime and the data API's session lifetime for a client legitimately holding its own refresh credential. No other identity was accessed.

Enforce the intended maximum age at the authorization boundary used by all data operations. Add a regression that ages an otherwise active provider session and confirms that refreshing its token cannot extend protected access past the configured limit. Keep the existing cookie, expiry, logout and suspension checks. See [Supabase user sessions](https://supabase.com/docs/guides/auth/sessions).

### M2-R2 · Medium · An ineligible office bearer can satisfy last-admin protection

`supabase/migrations/202612140001_identity.sql:65–77` denies an office bearer with a provider ban or soft deletion. The governance counter at lines 99–120 counts membership status and title only. Bootstrap at lines 123–132 relies on that counter and can appoint a provider-ineligible member because it checks active membership only.

In the isolated database, the count began at one and the number of office bearers eligible under the account-level checks was one. A temporary provider ban inside an owner transaction left the counter at one while eligible office bearers fell to zero. Rollback restored both to one. The earlier integration case proves the concurrent TPC demotion invariant for two healthy members. It leaves provider lifecycle changes outside that invariant. The finding requires a provider-side administrative change. A student could not perform it through any reviewed path.

Align governance and authorization around a common account eligibility check. Integrate provider-side lifecycle changes into the serialized administration boundary, or define and test a restricted and audited recovery path when the provider independently revokes the final office bearer. Add a mixed eligibility and concurrent demotion regression. Check initial appointment against the same eligibility rules.

## Low-severity findings and validation gaps

- **M2-R3 · Low · Public profile API uses a table-wide read grant.** In `supabase/migrations/202612140001_identity.sql:20–29,89–94`, a public row exposes its internal account UUID through PostgREST. The public page uses an explicit projection in `src/server/access.ts:67–68,95–102`. The anonymous SQL grant covers every table column, including future additions unless grants are revised. No email or private profile row was exposed in the exercised paths. Before adding M3 data, serve a deliberately public projection or explicitly grant columns, and assert the public response's exact field set.
- **M2-R4 · Low · Origin checking needs explicit regression coverage.** There is no configured extra allowed origin. Browser mutation forms use Next Server Actions and authenticated mutations recheck permission on the server. Next compares a supplied Origin with the host, with special handling for forwarded host and missing Origin. Tests do not cover those cases or cross-origin Server Action behavior. I did not demonstrate a browser CSRF bypass. Add a negative origin test and review trusted forwarded-header handling and host-derived cookie security before network exposure. See [Next.js Server Actions configuration](https://nextjs.org/docs/app/api-reference/config/next-config-js/serverActions).

## Boundary observations

- **Identity and abuse protection.** The server validator and Auth user trigger require the exact institutional domain. The trigger creates membership only after provider confirmation. The JWT's OTP method is required by RLS. Wrong and expired codes were rejected in integration. Application throttles are process-local and the provider applies its own limits. Distributed abuse resistance, real SMTP behavior and account eligibility beyond mailbox control are outside the local evidence.
- **Session and private data.** The production build reported dynamic rendering for all identity-dependent routes. The browser suite covers `private, no-store` on protected responses, logout and access with a revoked session. PostgREST responses are marked private and non-storable by the pre-request hook. Auth credentials and bearer tokens are handled server-side in the app. Loopback is HTTP, and the Mailpit inbox is readable by processes on the trusted local machine. Use the stack exclusively for synthetic data.
- **Ownership, roles and SQL grants.** Catalog checks confirmed that `anon`, `authenticated` and `authenticator` have no direct member update, audit write, Auth user read or bootstrap execute privilege. The authenticated role can invoke `manage_member`, which separately checks live office authority before and after the governance lock. Multiple legitimate office titles, denied self-promotion, denied cross-owner operations and post-suspension denials are exercised. The exact target UUID and stale expected fields are checked through the RPC. Authenticated and anonymous roles have distinct profile policies.
- **Audit.** No raw credential fields are logged to the membership audit table. A failed last-admin transition leaves no extra row. Membership updates and their audit records share a transaction. A trusted owner can change the database, and an owner-originated operation without an actor is labeled bootstrap by the trigger. The local role boundary is exercised. External tamper resistance and operator-attributed lifecycle events remain decisions for any production environment.
- **Migration and regression scope.** Restart of the existing isolated test stack succeeded. Database migration history showed both project migrations and the runner rejected no checksum. The pinned archives and transactional migration sequence were inspected. I did not recreate the database from scratch or independently run hosted Linux CI. The browser suite contains the enhanced profile publication and withdrawal checks. Genuine OTP flows run on all four projects. Protected M1 route regressions use a legitimately issued test administrator token.

## Independent execution record

| Command or probe | Result |
|---|---|
| `npm.cmd run local:test` | Existing isolated Auth, PostgreSQL, PostgREST and Mailpit restarted successfully |
| `npm.cmd run lint`, `npm.cmd run typecheck` | Passed |
| `npm.cmd test` | 5/5 passed |
| `npm.cmd run test:integration` | 8/8 reported, comprising seven scenarios and their parent test |
| `npm.cmd run build` | Passed |
| `npm.cmd run test:e2e -- --output test-results/m2-independent` | 60/60 passed in 1.5 minutes. No skips. All four Chromium viewport projects ran the enhanced visibility flow and M1 regressions |
| `npm.cmd audit --audit-level=high --fetch-retries=0` | Zero known vulnerabilities reported |
| Supplemental grants, provider ban and refresh probes | Expected grants confirmed. M2-R1 and M2-R2 reproduced |
| Supplemental OTP and logout probe | Wrong recipient 403, correct recipient 200, reuse 403. The revoked bearer returned zero membership rows after logout |

The browser report is retained locally in `test-results/m2-independent`. The Playwright server exited automatically and the review test stack was stopped.

## Milestone gates

Fix M2-R1 and M2-R2 and pass new regressions before the M2 milestone commit. Verify the origin and projection hardening before expanding protected data and mutations in M3. M3 design work can proceed. Connecting uploads or private media to this identity layer should wait for the M2 follow-up and re-verification. Hosted CI and institutional policy decisions remain separate gates. No application code, Git commit, deployment or external infrastructure was changed.
