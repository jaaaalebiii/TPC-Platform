# M8 Phase 7C - Compact editorial photo detail

## Findings and implementation

The earlier viewer used a full-width dark stage with a 76svh image, placed all metadata below it, and hid comments behind a Discuss modal. That structure pushed the title, photographer, actions, and conversation below the fold and made portrait images dominate the viewport.

The new detail view is a warm-paper editorial spread. Desktop uses a bounded two-column layout: authorized photograph left; category, title, photographer/profile, date, engagement, and always-visible Conversation right. Tablet and mobile stack image first, then details. Frame caps are 520px at desktop, 500px at tablet, and 370px at mobile. Images preserve their complete stored aspect ratio using `object-fit: contain` through the existing authorized `/media/{id}/{variant}` route.

Comments and the existing composer are inline. Report photograph remains separate. Owner-only editing, deletion, and editorial consent actions remain under Photo settings; the detail response does not include persisted consent state, so the UI says so and preserves the explicit actions. Direct links, Escape, arrow navigation, Back/Forward, and prior Explore/Discover return behavior remain. UNFOLD branding, counters, full-screen stage, transition-name plumbing, React `ViewTransition`, viewfinder controls, entrance animation, and Discuss drawer were removed.

`PhotoDisplay` no longer applies its intrinsic aspect ratio to the detail wrapper, which had made the frame exceed its mobile cap. Feed images retain that ratio. No API, auth, data, media authorization, consent, or storage behavior changed.

## Orientation and responsive evidence

The browser test creates real synthetic PNGs at 640x960, 800x800, and 960x640 during the test, uploads them through the real app, waits for decoding, checks natural ratios/orientation and `object-fit: contain`, and verifies frame caps at 375, 768, and 1440px. Captures are saved as `test-results/m8-photo-detail/{portrait|square|landscape}-{375|768|1440}.png`; these ignored test artifacts are synthetic, not production assets.

The current local E2E database can have no homepage-eligible public lead after synthetic content accumulates. Homepage tests therefore assert the designed empty state when no lead is returned; successful decoded media, detail navigation, and retry remain covered in Explore and the uploaded orientation test. At narrow widths the homepage caption overlays the hero link; its background now passes pointer events through while the actual attribution link remains interactive. The test activates the exposed photo area.

## Verification

Final commands and outcomes:

- `npm.cmd run lint` - passed.
- `npm.cmd run typecheck` - passed.
- `npm.cmd run test` - passed: 9 files, 26 tests.
- `npm.cmd run build` - passed.
- `npm.cmd run test:e2e -- e2e/explore.spec.ts e2e/media.spec.ts e2e/photography.spec.ts e2e/editorial.spec.ts e2e/avatars.spec.ts --project=desktop --project=tablet --project=phone --project=mobile --workers=1` - passed: 68/68 across desktop, tablet, phone, and reduced-motion mobile.
- `git diff --check` - passed; Git emitted only Windows LF-to-CRLF notices.

All changes remain uncommitted. Existing M8 Phase 7A upload files are preserved.
