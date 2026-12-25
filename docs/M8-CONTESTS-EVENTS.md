# M8 Phase 6 — Contests and Events

## Scope and preserved workflows

Phase 6 applies the M8 earthy editorial palette and typography to the shared public and student contest/event views and the corresponding committee pages. It changes presentation only. Route roots, query pagination, server projections, server actions, rules, visibility checks, registration/capacity/waitlist behavior, judging, moderation, results publication, attendance, CSV export and IST formatting remain the existing M4/M6 implementation.

- Public contest discovery and detail keep the contest stage, theme, open/close times, eligibility, entry limits, rules, scoring criteria, consent-controlled published results and the student entry link.
- Student contest pages keep submission, upload recovery, replacement, caption editing, withdrawal, gallery consent and assigned judging.
- Committee contest pages keep draft creation/editing, invitation and judge assignment, scheduling, judging, result approval/publication, cancellation and archival.
- Public event discovery/detail keep authorized optional posters, event kind, venue, schedule, registration window, stage and capacity. Student pages keep registration, waitlist, cancellation and history. Committee pages keep event management, attendee actions, attendance, audit history and authorized CSV export.
- Event posters continue to request `/media/{id}/large`; contest images continue to request `/contest-media/{purpose}/{id}`. `ActivityImage` adds loading, unavailable and retry presentation around those same URLs. It does not use the Next image optimizer or add caching. Poster consent and media authorization remain server enforced.
- No contest cover-image field exists in the current data projection; contest listings stay typography-led. Events without an approved poster render without fabricated imagery.

## Verification

- `npm.cmd run lint` passed.
- `npm.cmd run typecheck` passed.
- `npm.cmd run test` passed: 9 files, 26 tests.
- `npm.cmd run build` passed.
- `npm.cmd run test:e2e -- e2e/contests.spec.ts e2e/events.spec.ts --project=desktop --workers=1`: passed, 2/2. The failed-image scenario aborts one authorized gallery request, verifies the unavailable state, retries the same protected route, and verifies decoding. The harness uses the production build, so the final run followed a clean rebuild after the image recovery change.
- The browser tests visit discovery/detail at 375px, 768px and 1440px, assert no horizontal overflow, capture screenshots, and run axe checks. The contest flow covers lifecycle, independent judging, publication and withdrawal; it also verifies a real authorized gallery image, an intercepted failure state, retry, and continuing private media controls. The event flow covers scheduling, public access, registration, capacity-one waitlisting, cancellation, promotion, attendance and private CSV.
- `git diff --check` passed.

Screenshots are ignored Playwright artifacts under `test-results/m8-phase6/`: `contest-discovery-{375,768,1440}.png`, `contest-detail-{375,768,1440}.png`, `event-discovery-{375,768,1440}.png` and `event-detail-{375,768,1440}.png`. They show explicitly synthetic test records and are not production content.

## Limitations and next phase

This phase does not add contest imagery or change data ordering, event categories, date semantics, eligibility or status transitions. Loading/error recovery is shared by contest media and event posters, but only the contest result image path has a dedicated intercepted-failure browser assertion. Committee forms and judging retain their existing interaction structure with improved contrast and spacing; a full admin/dashboard redesign remains deferred to dashboard polish. No hosted services or production data were used.

## Phase 6B — Visual composition refinement

- Public Contests now promotes the first currently open contest, otherwise the first scheduled contest, into an image-free exhibition plate using only its existing theme, title, status and close time. Remaining contests are compact, divided catalogue rows. Scheduled summaries derive `Open` or `Closed` from their existing UTC open/close timestamps for display only; backend lifecycle and eligibility remain authoritative. Student and committee listings use the catalogue rows without the public feature treatment.
- Events now use a separate date-first calendar line: IST day, month, year and time lead each activity, followed by the existing category, title, venue, schedule, status, availability and registration. Existing authorized posters remain optional and continue to use the same protected media route.
- Listing titles and introductions use a compact scoped variant of `Preview`. Contest status colors and event category details distinguish the catalogue from the calendar while retaining the M8 palette and focus states. There are no added images, records, APIs or data ordering changes.
- Visual comparison: the earlier uniform two-column cards are preserved under `test-results/m8-phase6-before/`; updated screenshots are under `test-results/m8-phase6-after/`. Both discovery pages were inspected at 375px, 768px and 1440px. After refinement, Contests has a featured theme-led composition plus ruled catalogue rows, while Events uses large date numerals and a single-column timeline. Mobile screenshots show the date/title/status hierarchy without horizontal overflow. Contest scheduled, open, closed and published states use separate restrained treatments.
- Phase 6B verification: lint, typecheck, unit tests (9 files / 26 tests), production build, focused contest/event Playwright tests (2/2), responsive overflow assertions at all three widths, axe scans and `git diff --check` passed. New screenshots cover both listing and detail pages at each viewport under `test-results/m8-phase6-after/`.
