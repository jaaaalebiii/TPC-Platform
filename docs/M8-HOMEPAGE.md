# M8 Phase 3 — Public homepage

## Content and privacy boundary

The homepage is a server component and reads photography through the existing
`photo_feed` RPC with `public_only: true`. It never reads campus-only or private
feed results. Photographs render through `PhotoDisplay` and the existing
`/media/:id/:variant` endpoint, which rechecks current visibility; no member
media goes through Next.js image optimization. Author links are emitted only
when the public feed returns a public username. The synthetic avatar-attribution
fixture is excluded from the editorial gallery.

Announcements and published contest results come from `editorial("public")`;
upcoming events come from `upcomingEvents()` and its public event RPC. Empty
photo states and navigation to contests/events remain useful when those feeds
have no items. Preview fixtures are still marked by the shared prototype footer.
No auth, data, RLS, storage or deployment behavior changed.

## Verification

- `npm.cmd run lint` — passed.
- `npm.cmd run typecheck` — passed.
- `npm.cmd run test` — passed, 9 files / 26 tests.
- `npm.cmd run build` — passed; `/` is server rendered.
- `npm.cmd run test:e2e -- e2e/home.spec.ts e2e/routes.spec.ts e2e/about.spec.ts e2e/members.spec.ts --project=desktop` — passed, 9 tests. The home test checks 375px, 768px and 1440px, horizontal overflow, axe, authorized media URL shape, real hero image decode and 200/no-store response, production reference-route denial, the three curated teaser links and the image retry request. About, Members and route regressions passed alongside it.
- Screenshots at 375px, 768px and 1440px are captured by the homepage browser test in ignored Playwright output under `test-results/`.

M8 Phase 3B adds a local-only image endpoint for the eight ignored design
references. It requires the explicit development environment toggle and
loopback host; production requests return 404. Reference content is labeled in
the UI and kept separate from the normal public TPC feed. The gallery in normal
mode continues to use only the `public_only` feed and authorized `/media` URLs.

The latest browser run uses the isolated local synthetic preview database.
Empty-feed content is implemented but was not exercised against an empty
database. Manual preview checks found the active backend was using the test
object namespace while the dev app defaulted to local storage. Starting the
app with `TPC_MEDIA_TEST=1` aligned those namespaces; all three public feed
images then decoded, and their `/media` responses were 200 with
`private, no-store`. The local preview endpoint returned 200 and all eight
reference photos decoded at the three viewport widths. The local production
E2E route check returned 404. A direct live Render request could not connect
from this environment, so hosted status was not independently checked. See
[M8 reference review](M8-REFERENCE-REVIEW.md).
