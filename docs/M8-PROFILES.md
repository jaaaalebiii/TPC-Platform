# M8 Phase 5 — Member profiles and portfolios

## Implementation

- Public photographer pages continue to resolve through `visibleProfile`, so profile visibility and member-status checks remain server enforced. Existing profile fields supply the display name, username, biography, interests, Instagram and website links; no additional personal data is introduced.
- Public and owner portfolios reuse `PhotoFeed` and the existing caller-scoped photography feed. The page does not widen media visibility or bypass `/media` authorization. The owner view and profile editor still use the existing account checks, forms, avatar editor and APIs.
- Public profile, owner portfolio and edit pages now use a shared responsive M8 editorial stylesheet. Edit controls remain in a dedicated, high-contrast form panel. Portfolio credits emphasize the existing photographer attribution and category rather than repeating engagement totals.
- Avatar loading begins after hydration so a missing private avatar cannot make the initial server-rendered fallback appear as a broken image. A failed avatar request continues to show initials; the existing update event still refreshes a changed avatar.
- Empty portfolio copy is profile-aware, and its link no longer labels a profile portfolio as a public feed.

## Verification

Executed `npm.cmd run test:e2e -- e2e/profiles.spec.ts e2e/avatars.spec.ts --project=desktop --workers=1`: 2 passed. The profile browser test creates a synthetic public profile without an avatar or photographs, checks approved profile links and absence of email disclosure, and visits the public profile, owner page and edit page at 375, 768 and 1440 pixels. It also checks horizontal overflow and axe accessibility findings and saves screenshots as Playwright test artifacts under `test-results/`.

The avatar browser test exercises the existing avatar upload, crop, private response, visibility, moderation and deletion flow. It confirms that owner avatars decode in comments and Explore. Its assertions now select the current synthetic user's avatar directly instead of relying on stale or ambiguous card selectors.

Other checks: `npm.cmd run lint` passed; `npm.cmd run typecheck` passed; `npm.cmd run test` passed (9 files, 26 tests); `npm.cmd run build` passed; `git diff --check` passed. No hosted environment was used. These local tests do not replace hosted service verification.

## Limitations

No new category filtering or profile fields were added. Portfolio contents continue to follow the existing feed's visibility rules and available profile data. Screenshots and synthetic test records are local test artifacts/data, not approved public content.

## M8 Phase 5E — Profile editor refinement

The edit page now uses a centered cream editorial surface, one page heading, grouped personal details, links and privacy fields, and a separate profile-photograph panel. The native file input remains the real keyboard-focusable picker, styled as an Upload/Change photo control. Selection still opens the existing crop preview; it does not upload until Save picture is pressed. The filename is shown, client and server image checks remain in place, and Remove photo appears only after the authorized avatar image has loaded. Avatar upload and deletion continue using the existing `/api/avatar` endpoints.

Verification: `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run test` (9 files, 26 tests), and `npm.cmd run build` passed. `npm.cmd run test:e2e -- e2e/avatars.spec.ts e2e/profiles.spec.ts --project=desktop --workers=1` passed (3 tests). Browser coverage includes the 375px, 768px and 1440px edit layouts, keyboard focus and pointer activation of the accessible file picker, invalid and oversized files, preview/crop/save/remove, profile validation and persistence, and axe checks. Desktop and mobile-width screenshots are retained as ignored Playwright artifacts in `test-results/`.
