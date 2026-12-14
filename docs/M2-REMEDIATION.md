# M2 remediation

14 December 2026 · Windows and Ubuntu WSL 2 · Synthetic identities only

This change addresses the four findings in the [independent M2 review](M2-REVIEW.md). The existing local runtime and migration history were reused. No application commit, deployment or external service was created.

## Controls and regression evidence

| Finding | Change | Regression |
|---|---|---|
| M2-R1 · Session age | `internal.actor()` now requires the provider session creation time to be less than one hour old. The JWT expiry, provider session expiry, OTP method, matched session, membership cutoff and account eligibility checks still apply. The database uses the statement timestamp. | Make a genuine OTP session, age its provider row to 61 minutes, confirm the original token sees no membership, refresh successfully with Auth and verify the newly issued token can neither read membership nor create a profile. The independent pre-remediation probe had returned a membership row for a refreshed aged session. |
| M2-R2 · Administrator eligibility | The session and governance checks share `internal.provider_eligible()`. The provider and membership statement triggers serialize changes through a write to the governance row. The mutation rechecks permissions after acquiring that lock. The row trigger requires an eligible alternative office bearer before removing or suspending the last eligible office bearer. The legacy counter remains membership bookkeeping. Initial appointment checks provider eligibility and previous appointment history. | Hold a provider ban transaction open and observe a directory mutation waiting in PostgreSQL. Commit the ban and require both concurrent demotion and suspension of the remaining eligible office bearer to fail. The unchanged two-healthy-admin scenario still requires exactly one successful demotion. Exercise full provider lockout, rejected recovery to a banned target, private recovery privilege, committed audit metadata, old session denial, fresh OTP access, and rejection of another recovery once an eligible administrator exists. |
| M2-R3 · Profile data minimization | Table-wide SELECT and INSERT grants are removed. Anonymous and authenticated readers explicitly select username, display name, biography, interests, Instagram handle and website through RLS. Ownership, visibility and record IDs stay internal. The owner-only projection uses a current session and returns the owner's own visibility for editing. Profile creation defaults to the caller's internal UUID, without accepting it as an input column. Editing filters by the caller's current username and is still enforced by owner RLS. | Assert the exact field set for anonymous and authenticated public reads. Deny wildcard selection, internal ID filtering and visibility selection. Deny the owner projection to anonymous requests and confirm it returns no other account's row. Keep cross-owner read and write denial, duplicate usernames, visibility transitions and the browser publication/withdrawal tests. |
| M2-R4 · Server Action origin | Every mutation checks a canonical configured browser origin before processing user input or reading or changing the session. Missing Origin fails closed. Next's own Server Action check remains enabled. Host and forwarded host do not establish application trust or cookie security. HTTPS is required outside local HTTP loopback. | Capture a genuine signed-in profile form request. Reject a mismatched origin, the wrong scheme on the same host, a null origin, a missing origin and a mismatched origin paired with a matching untrusted forwarding header. Check the database after every rejection. Submit the same form with the configured origin and confirm the profile persists. This tests the actual production action and database across all four viewport projects. |

The additional migration is `supabase/migrations/202612140003_m2_remediation.sql`. Earlier migrations were left untouched. The provider eligibility trigger serializes changes to confirmation, email, soft deletion and ban fields. A provider operation can still make the last office bearer ineligible, since legitimate external revocation must take effect. In that case the owner recovery process applies. Shared locking may increase contention when provider eligibility and committee changes overlap. The current checks use synthetic functional and concurrency scenarios.

Next's default origin check accepts missing Origin and compares hosts for supplied origins. The explicit guard also compares the scheme and does not allow a forwarded host to select a trusted origin. The default canonical origin is `http://127.0.0.1:3000`. Set `TPC_APP_ORIGIN` to the exact browser origin when changing hostname or port. Playwright sets it to its own loopback test origin. See [Next.js Server Actions configuration](https://nextjs.org/docs/app/api-reference/config/next-config-js/serverActions).

## Audited recovery after provider lockout

1. Confirm an authorized provider operation left zero eligible office bearers. Record a non-sensitive incident reference outside the database and independently verify the intended active student and appointment. This process leaves the external ban intact.
2. Use the authorized database owner's trusted console. Run the parameterized equivalent of the call below in its own transaction. The UUID is that of the verified replacement member. Use one of `president`, `secretary` or `treasurer` and a short ticket identifier containing letters, digits, dot, hyphen or underscore.

   ```sql
   select internal.recover_admin(
     '00000000-0000-0000-0000-000000000000'::uuid,
     'secretary',
     'INC-123'
   );
   ```

3. The function requires an earlier appointment, zero currently eligible office bearers and an eligible active student. It records a `recovery` event on the membership transition with the database session role, target, former and new title, UTC event timestamp and incident reference. It invalidates the replacement's existing sessions. Use a fresh OTP for the replacement and verify the directory and audit record. A shared local `postgres` role identifies the database principal. Record the human operator in the corresponding incident record.
4. The provider-ineligible office bearer retains their existing title. If eligibility returns, the committee should review that office assignment through the normal authorized and audited workflow. No provider ban is lifted by recovery itself. User-facing clients cannot execute bootstrap or recovery.

## Verification notes

- The first browser run passed 56 of 64 cases. Four onboarding runs and four positive origin controls failed when PostgREST tried to return primary-key metadata after ID read privileges were revoked. Profile writes now use minimal responses. Inserts require HTTP 201, and updates require an exact count of one affected row. This preserves column restrictions while confirming mutation success.
- Browser coverage includes existing M1 routes and media, genuine six-digit Mailpit OTP, resend, onboarding, profile editing and publication, sign-out, role navigation, suspension and restoration.
- Hosted Linux CI, production delivery and physical-device testing remain outside the local verification scope.

## Final local results

| Command | Result |
|---|---|
| `npm.cmd run local:test` | Applied migration 003 to the existing isolated test stack and reached readiness |
| `npm.cmd run lint` and `npm.cmd run typecheck` | Passed |
| `npm.cmd test` | 5/5 passed |
| `npm.cmd run test:integration` | 10/10 reported. Nine real-service scenarios plus the parent test |
| `npm.cmd run build` | Passed using Next.js 16.5.1 |
| `npm.cmd run test:e2e -- --output test-results/m2-remediation-final` | 64/64 passed in 1.5 minutes across 320, 390, 768 and 1440 pixels. Includes 52 M1 regression cases |
| `git diff --check` | Passed |

The final origin tests deliberately exercised rejected requests, which produce expected rejection logs from Next or the application guard. The test verified the database remained unchanged until the same-origin submission. The local stack was stopped after verification.

## Rollback and follow-up

The local migration runner applies new SQL transactionally and records its checksum. Keep the earlier migration files immutable. A follow-up should use a reviewed forward migration or an isolated database backup. Keep the application and database authorization changes matched. Final independent re-verification and hosted CI remain open before a milestone commit.
