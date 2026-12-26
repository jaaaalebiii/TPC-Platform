# M8 Phase 8A — Release readiness

**Recommendation: CONDITIONAL** — local verification is complete, but no hosted Render, Supabase, SMTP or deployed-preview checks were performed. Do not treat local results as hosted release approval.

## Baseline and working tree

- Branch: `feature/m8-visual-identity`.
- M8 checkpoint: `2b7f5dd8ae7820f03f7fc730c75242aab8f9083b` (`feat(m8): polish upload workspace and editorial photo detail`).
- Stable M7C baseline: `a8b6bd1` (`feat: implement M7C hosted committee preview compatibility`).
- No changes were staged, committed, pushed, merged or deployed during this audit.
- Existing Phase 7B dashboard files remain in the working tree. Phase 8A test, documentation, fixture and one narrowly scoped migration change are also uncommitted.

## Verification matrix

| Area | Command / evidence | Result |
| --- | --- | --- |
| Lint | `npm.cmd run lint` | Pass; ESLint with zero warnings allowed. |
| TypeScript | `npm.cmd run typecheck` | Pass; Next route types and `tsc --noEmit`. |
| Unit | `npm.cmd test` | 26/26 tests, 9/9 files. |
| Real local-service integration | `npm.cmd run test:integration` | 43/43 tests. Local PostgreSQL, RLS, Supabase Auth/PostgREST and isolated object storage were exercised. Migration `202612260022_event_poster_consent_target.sql` is applied in the isolated local test database. |
| Browser regression | `npm.cmd run test:e2e -- --workers=1` | 168/168 passed across desktop 1440px, tablet 768px, phone 390px, and 320px/reduced-motion projects. Serial execution avoids shared local-database ordering races. |
| Production build | `npm.cmd run build` | Pass; 22 static pages generated and dynamic routes built. |
| Diff hygiene | `git diff --check` | Pass; Git reported only configured LF-to-CRLF working-copy notices. |

No test was skipped in the final E2E run. Deliberately rejected untrusted Server Action requests log Next.js origin errors; the corresponding negative-origin assertions pass. An earlier parallel run exposed stale pagination assumptions and one transient image decode timeout. Pagination assertions were corrected to follow persisted data; the orientation case passed in isolation and in the final serialized run.

## Coverage inventory

| Scenario | Coverage and limits |
| --- | --- |
| Authentication, OTP, sessions and suspension | Real local Auth/Mailpit and database integration plus browser OTP, logout, replay and suspension tests. Hosted SMTP delivery remains untested. |
| Profiles and avatars | Profile create/edit, visibility, ownership, avatar validation, crop, replacement/removal and fallback covered in browser and integration suites. |
| Public Explore and campus Discover | Public filters, authorized decoded media, retries, navigation and privacy are covered. Student route/navigation and authenticated photography flows are covered; no hosted campus-member dataset was used. |
| Public/campus/private media | PostgreSQL/RLS and HTTP-route tests cover cross-identity access, visibility, suspension, deletion, retries and protected derivatives. Hosted CDN/storage behavior remains untested. |
| Upload, deletion and ownership | Browser tests use actual local upload/processing/storage. Integration tests cover quotas, idempotency, failed writes, leases, cleanup, bounded retries and recovery. |
| Likes, bookmarks and comments | Browser and database integration tests cover permitted engagement, private bookmarks, comments, rate limiting and visibility. |
| Consent, reporting and moderation | Consent withdrawal, reports, audited hide/restore and authorization covered in browser/integration suites. |
| Contests and judging | Browser plus real database/storage integration cover eligibility, deadlines, private submissions, blind judging, consent, scoring and publication boundaries. |
| Events | Browser and integration cover deadlines, concurrency, capacity, FIFO waitlists, cancellation, attendance, private attendee data and exports. |
| Committee and navigation | Role access, moderation, dashboard routes, keyboard menu navigation, focus/escape behavior and viewport overflow are exercised. Equal office-bearer authority is integration-tested. |
| Accessibility and responsiveness | Automated axe scans cover selected public routes; keyboard and reduced-motion assertions run in Playwright. Responsive screenshots/layout checks cover 375, 768 and 1440px, with a 320px reduced-motion project. Automated scans do not replace screen-reader or full manual WCAG review. |

Screenshots are ignored under `test-results/`. Photo detail captures include `test-results/m8-photo-detail/{landscape,portrait,square}-{375,768,1440}.png`; the 1440px portrait capture was visually inspected. Browser automation captured homepage, Explore, committee and other route evidence. No full manual screen-reader session or cross-browser/device-lab test was performed.

## Regressions resolved

1. Replaced the retired slideshow selector with assertions for the current editorial homepage, current Explore filtering, route navigation, media decode and retry behavior.
2. Moved synthetic image inputs from `public/demo/` to `test-fixtures/photos/`; E2E and demo seed scripts now read them from the test fixture directory. The built application contains no fixture photo bytes.
3. Updated the screenshot helper to distinguish an expected absent/private avatar (`404` with initials fallback) from an actual broken image; other image failures still fail the assertion.
4. Made timezone and moderation integration/browser assertions follow announcement/report pagination as persisted dates and historical fixture counts change. The fixture seed uses its existing stable idempotency namespace, so repeated test launches do not consume quota by creating another copy.
5. Removed a redundant About image-link accessible name that conflicted with its image alt name; retained the image's accurate caption text.
6. Fixed a demonstrated event-poster SQL ambiguity. `events.poster_image(uuid)` previously compared `p.id=post_id`, which could resolve the `photo_images.post_id` column and allow a consented decoy image to satisfy consent for another target post. The new migration compares `p.id=$1`; its real-service regression uses an unconsented target and a separate consented decoy, then verifies only the target's consent permits its own image.
7. Kept committee navigation touch targets at 44px in the existing Phase 7B styling.

## Security, assets and configuration

- M8's committed changes since M7C are presentation, typography, navigation, health endpoint and the explicitly gated local-reference preview; the M8 checkpoint diff did not change auth/session, Storage or RLS policy files. The new uncommitted event migration is the targeted SQL correction described above.
- Local integration tests verify RLS and direct API boundaries, one-hour session expiry, refresh limits, suspension, ownership, visibility, admin role boundaries, private contest/event data and media authorization. These are local isolated-stack results only.
- `design-references/m8/` remains ignored by `.gitignore` and is not tracked. Reference bytes are not in `public/`, test fixtures or build output. The local-reference handler requires development mode, explicit opt-in and a loopback Host; production-mode browser tests receive 404. The route exists in the production route manifest but fails closed at runtime.
- The four synthetic test photographs are outside `public/`, under `test-fixtures/photos/`. The production build's only raster asset is the TPC logo; no reference or test photograph is packaged.
- No `.env` or `.tpc` file is tracked or present in the change set; only `.env.example` is tracked. The `.tpc/`, `.next/`, `node_modules/` and Playwright output are ignored. Secret-pattern search hits only test code that checks rejection of fake key strings; no credential value was found in the reviewed changes.
- Local configuration defaults and the stable `feature/m7c-hosting` Render target were not changed.

## Hosted blockers and release steps

Before a controlled hosted preview, apply and checksum-review migration `202612260022_event_poster_consent_target.sql` in the hosted Supabase project, then verify the exact three-person beta gate, SMTP OTP, session expiry and revocation, private Storage policies/cleanup, media privacy after consent withdrawal/suspension/deletion, and the Render health/startup path using approved hosted settings. Confirm logs and caches do not expose private media. No hosted credentials were used here, and no cloud resource or deployment was created.

The remaining release risk is hosted service behavior and operational configuration, not a known failing local test. Reassess this recommendation after those hosted checks; this document does not authorize deployment.
