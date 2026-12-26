# M8 Phase 7B — Committee dashboard and admin experience

## Scope

Added a scoped M8 operations-desk treatment at the shared committee shell. The warm canvas, paper surfaces, charcoal type, terracotta actions and olive metadata now carry across overview, moderation, member management and existing contest/event administration screens. The desktop navigation is a compact sticky rail; tablet and mobile use the existing menu disclosure. Forms, status labels, cards and focus states receive readable light-surface styling. No server actions, route permissions, data sources, schemas or API contracts changed.

Existing workflows remain in their original components: live dashboard counts and quick links; report review and audited moderation; member role/status and avatar moderation; contest configuration, judge/scoring/result workflows; event lifecycle, registration/attendance management and authorized CSV export.

## Verification

Passed locally:

- `npm.cmd run lint`
- `npm.cmd run typecheck`
- `npm.cmd test` — 26 tests across 9 files.
- `npm.cmd run build`
- `npm.cmd run test:e2e -- --project=desktop e2e/shell.spec.ts e2e/contests.spec.ts e2e/events.spec.ts e2e/editorial.spec.ts --grep "committee workspace|switch layouts|committee can publish|creator consent|private submission|event registration"` — 6 passed. This covers committee navigation, announcement moderation, contest/judging, events/attendee export, and the responsive overview/member/moderation/contest/event routes at 375, 768 and 1440 CSS pixels with no horizontal overflow.

Screenshots are captured under ignored `test-results/` output. Phase 8A replaced the retired homepage slideshow assertion and made image-decode verification distinguish an expected missing-avatar fallback from broken media. The final complete browser run passed; see [M8 release readiness](M8-RELEASE-READINESS.md) for the test matrix and remaining hosted-only checks.

## Limitations

The styling deliberately reuses existing administrative markup. Dense contest judging and attendee tables remain function-first, and their existing content/permissions were not restructured. Screenshots contain the current isolated synthetic test fixtures only.
