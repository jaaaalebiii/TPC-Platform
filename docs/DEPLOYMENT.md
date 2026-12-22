# Hosted committee preview

This guide configures a non-production preview: Render Free runs the Next.js server; Supabase hosts Auth, PostgreSQL, PostgREST and a private Storage bucket. No hosted project, domain, SMTP account or credential has been provisioned or verified in this repository. Keep this preview limited to the three explicitly approved testers and synthetic content until operational and institutional approvals are complete.

## Supabase project

1. Create a new Supabase project in the approved region. Do not connect an existing student-data project. Keep the project URL and database password in a password manager.
2. In **Project Settings → API Keys**, create/copy a publishable key and a server-only secret key. Current `sb_publishable_…` and `sb_secret_…` keys are supported. Legacy `anon` and `service_role` JWTs are also accepted; rotate a legacy service-role JWT if it is exposed. Never put the secret key in a `NEXT_PUBLIC_*` variable, source file, browser or issue.
3. Configure **Authentication → SMTP Settings** with the committee’s approved SMTP provider. Verify the sender domain and credentials with that provider. Enable email OTP, retain six-digit codes and the five-minute OTP lifetime, and keep the Auth access-token lifetime at 3600 seconds. Supabase must be configured to send real mail; Mailpit is local-only. Do not enable open registration as a substitute for the application/database allowlist.
4. Install the Supabase CLI from its official instructions, authenticate, link this repository to the new project, and apply the versioned migrations from the repository root:

   ```text
   supabase login
   supabase link --project-ref <project-ref>
   supabase db push
   ```

   Review the proposed migration list before applying it. The migration run must include `202612220020_hosted_preview.sql` and `202612220021_beta_allowlist_exactly_three.sql`. The migrations create the private `tpc-private-media` bucket with a 20 MiB limit and image/WebP plus binary-original MIME types. Confirm `storage.buckets.public = false`. Do not add public Storage policies or object URLs. All application media remains behind TPC authorization routes; the service key bypasses Storage RLS and is only used by this server-side adapter.
5. Create three distinct institutional preview addresses. Add those exact lowercase addresses to Render’s `TPC_BETA_EMAILS` and to Supabase using the SQL Editor as the project database owner (replace the example addresses; do not leave these examples in place):

   ```sql
   insert into internal.beta_emails(email) values
     ('approved-one@sitpune.edu.in'),
     ('approved-two@sitpune.edu.in'),
     ('approved-three@sitpune.edu.in');
   select count(*) = 3 as exactly_three from internal.beta_emails;
   ```

   The account creation trigger and account eligibility function reject all other addresses. The gate fails closed unless the database table contains exactly three entries. To change testers, use a reviewed SQL transaction that replaces all three rows and update Render’s environment in the same maintenance window. Do not insert real users outside this explicit approval.
6. Create the dedicated media worker login, using a newly generated random password stored only in your password manager and Render. Run as the project database owner:

   ```sql
   alter role tpc_photo_worker login password '<new-random-password>';
   ```

   Do not grant this role membership in `postgres`, `service_role`, `authenticated`, or any broad role. Its migrations grant database `CONNECT`, schema `internal` usage and only the photo/contest/avatar completion, release, reap and orphan-check functions; it receives no table grants. Use the Supabase **Session pooler** connection details, replace the username with `tpc_photo_worker.<project-ref>`, use database `postgres`, and require TLS. Do not use a transaction pooler URL for this direct worker connection.

## Render web service

1. Create a Render **Web Service** for the repository and the reviewed branch. Select the Node runtime and Node `22.17.0` or later within the package’s supported Node 22 range. Do not select a static site: server actions, media authorization and OTP require a running Node server.
2. Use build command `npm ci && npm run build`, start command `npm run start:hosted`, and health check path `/api/health`. The hosted launcher binds Next.js to `0.0.0.0:$PORT`, validates required configuration before start, and schedules private-object cleanup while the instance is active.
3. Set the following in Render’s server-side Environment page. `TPC_APP_ORIGIN` must be the exact HTTPS origin Render assigned (no path). Never commit these values.

| Variable | Value and purpose |
| --- | --- |
| `TPC_APP_ORIGIN` | Exact Render HTTPS origin, used by Server Action origin protection. |
| `TPC_SUPABASE_URL` | Project origin such as `https://<project-ref>.supabase.co/`. |
| `TPC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable project key, sent as `apikey` alongside the member JWT. |
| `TPC_SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase `sb_secret_…` key (preferred), or legacy `service_role` JWT; Storage only. Despite the compatibility variable name, it must be elevated and secret. |
| `TPC_WORKER_DATABASE_URL` | TLS Session Pooler URL for `tpc_photo_worker.<project-ref>`, with the dedicated worker password. |
| `TPC_DATABASE_CA_PEM` | Optional trusted database CA PEM if the pooler certificate chain is not in the Node trust store. Leave unset otherwise; never disable TLS verification. |
| `TPC_BETA_EMAILS` | Exactly three unique lowercase `@sitpune.edu.in` addresses, comma-separated, matching `internal.beta_emails`. |
| `PORT` | Supplied by Render; the launcher defaults to 10000 only for local checks. |

Do not configure `TPC_AUTH_URL` or `TPC_DATA_URL` with this architecture; `TPC_SUPABASE_URL` selects `/auth/v1` and `/rest/v1` on the same gateway. Do not set local `.tpc` credentials or `TPC_LOCAL_MODE` in Render. The repository `.env.example` contains placeholders only.

## Verification before inviting testers

- Confirm `supabase db push` reports all migrations current and no migration was edited after application.
- Confirm the bucket exists, is private, and has the configured size and MIME restrictions.
- Confirm all three allowlist entries exactly match Render; test one approved and one unlisted synthetic identity. Check that an unlisted signup creates no Auth user.
- Confirm SMTP delivers a real six-digit OTP only to the approved addresses; verify wrong, expired, replayed and unlisted codes fail. Never put codes in logs.
- Confirm `/api/health` returns 200 only when Auth, PostgREST and the dedicated worker DB connection respond. A 503 is expected while any required dependency is unavailable.
- Confirm a member can upload and retrieve authorized media, while direct public Storage URLs and unauthorized member routes fail. Test visibility withdrawal and suspension after a prior request.
- Confirm profile avatars, photography and contest originals survive a Render restart, cleanup removes only unreferenced objects, quotas remain database-enforced, and no private API response is cacheable.
- Check Render logs and browser network requests for credentials or private data before allowing use.

## Limits and blockers

The isolated local test database has migrations through `202612220021_beta_allowlist_exactly_three.sql`; the stored SHA-256 digests for 020 and 021 match the working files. After migration 021 was applied, `node --test --test-concurrency=1 integration/hosted-preview.test.mjs integration/identity.test.mjs integration/photography.test.mjs integration/avatars.test.mjs` passed **26/26**. This exercised two/three/four-address allowlist states, the real local Auth signup trigger, browser-role RLS and worker grants, OTP/session expiry/logout, suspension, profile/media privacy, upload retries, cleanup and quotas. Post-test inspection confirmed the local beta gate is disabled, the allowlist table is empty, and both migration digests match. `npm.cmd test -- --run tests/service-endpoints.test.ts tests/beta.test.ts` passed **6/6**; `node --test integration/cloud-objects.test.mjs` passed **4/4**; lint, typecheck and production build passed. No hosted Supabase or Render runtime was tested. Real SMTP delivery, database TLS CA selection, role-password configuration, hosted storage limits and service health must be verified in an approved isolated project. No SMTP provider, real email identities or credentials were supplied. Do not treat this implementation as production readiness.

Render Free sleeps after inactivity and has an ephemeral filesystem, so cold starts can be slow and local object persistence is unsuitable; the hosted adapter uses private Supabase Storage instead. Cleanup runs at startup delay and every ten minutes while the service process is awake; abandoned storage objects are eventually reconciled, not instantly deleted after a hard process loss. Supabase and Render free-tier quotas, sleep behavior, network and availability limits can change. Review current vendor limits before inviting testers. This preview is not an SLA-backed production deployment.
