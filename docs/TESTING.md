# Testing and release gates
Every milestone: baseline tests, new behavior tests, negative tests, regression suite, lint, strict typecheck, build, migration validation, independent review. Record exact commands/status, skipped checks and blockers. CI should run deterministic tests against isolated local services and real PostgreSQL policies, not only mocks. E2E with seeded accounts in Playwright (desktop and mobile viewport); use accessibility checks plus manual keyboard tests.

Required cases: login/unverified denial/recovery; user A cannot read/edit B private post or media; visibility changes remove unauthorized access; invalid images and oversized decoded dimensions rejected; upload interrupted/retried/duplicated; expired signed URLs; media job retries and orphan cleanup; stable pagination; moderation and reporting; simultaneous contest submissions at limit; deadline boundaries; judge assignment, blind identity leak in network payloads and URLs, score bounds, duplicate scoring, missing judge scores, ties, unauthorized result publication; registration duplicate and concurrent capacity; role revocation and last-admin protection; account deletion and consent withdrawal. Test direct API/storage access, not just hidden buttons.

Performance: agree targets after profiling; provisional pilot targets p95 feed API under 500ms on seeded staging workload excluding image transfer, usable feed on throttled mobile, test 50 concurrent browsing users and burst uploads/submissions without invariant violations. These are proposed, not measured. Review image sizes, memory, CDN/cache behavior and storage costs.

Release checklist: all applicable checks pass; no unresolved critical/high security findings; manual student/committee/faculty workflows approved; backups restored in staging; rollback documented; cost and privacy policy approved; institutional accounts configured; production monitoring and support contacts ready. No live deployment on agent self-certification alone.

## M1 regression contract

Run [local checks](M1.md) at the Git root. Keep tests/acceptance.ts independent of route configuration. Verify 18 page contracts and navigation controls at four viewport widths. Exercise delays, stale requests, repeated failures and retry. Contrast checks sample rendered backgrounds separately from axe. Browser tests own port 3100 for the run. CI retains failure output for seven days. Use synthetic data only in traces and screenshots.

## M2 regression contract

Use npm run local:test in a separate terminal. Run npm run test:integration and npm run test:e2e sequentially against that stack. See [M2 verification](M2.md). The test and development owner credentials differ. Never point these tests at a remote service. Each test identity uses a newly generated synthetic address and a real local mailbox. The role tests exercise actual SQL and PostgREST. The session and browser checks require working Supabase Auth. Browser traces are disabled to avoid retaining authorization headers and OTPs. The M1 route contract now requires real forms on implemented pages and a verified fixture for protected destinations. The prototype switcher must be absent.
