# M8 Phase 2 — Members gallery

## Data boundary

The repository has no public committee directory source. `rpc/directory` is
committee-only, while `/people/[username]` exposes an individual profile only
through the existing visibility-aware `visibleProfile` query. The Members page
therefore uses `src/content/members.ts`, separate from beta eligibility and
account records. It contains only the three names and roles supplied for this
preview. Portrait, Instagram, interests and public-profile fields are null.

`approvedMember` emits those optional fields only when their public-display
approval flag is true and their value passes a narrow format check. Portrait
assets are limited to local `/members/` image files; external image URLs are
rejected. A public-profile link still leads to the existing visibility-checked
profile route. This curated approach avoids changing the schema or treating the
beta allowlist as a directory. It requires a deliberate content update after
each member's applicable public-use approval; it is not a live roster.

## Interface

`/members` uses a CSS-only pointy-hex honeycomb on larger screens, with staggered
rows and clipped hit areas. Mobile uses full-width stacked member tiles. Native
buttons support pointer, touch, Enter and Space. Focus moves to the revealed
face and returns to the originating face. Reduced-motion preferences shorten
the flip transition. Unapproved or unavailable portraits use a neutral aperture
placeholder; the zero-member state is also explicit. About links into the page,
and the public navigation includes Members.

## Verification

- `npm.cmd run test -- tests/members.test.ts` — passed (8 tests). Covers row
  counts 0, 1, 3, 6 and 12, identity field filtering, explicit approval, and
  malformed portrait/social/profile values.
- `npm.cmd run test:e2e -- e2e/members.spec.ts e2e/about.spec.ts
  e2e/routes.spec.ts --project=desktop` — passed (7 tests). Checks 375px,
  768px and 1440px, overflow, axe accessibility, touch, mouse, keyboard, focus
  return, reduced motion, About navigation and the public route contract.
  Screenshots are in ignored Playwright output.
- `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build` — passed.
- `npm.cmd run test` — passed (9 files, 26 tests).

No database schema, RLS, authentication, account, profile-visibility, media
authorization or storage code changed. Real portrait loading and failure are
not represented by approved assets in the current preview; the UI retains a
failure fallback but that path has not been exercised with a real approved
member portrait. No member has an approved Instagram or profile link in the
current curated data, so the rendered page correctly contains none.
