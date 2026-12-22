# M7B — UI polish and IST support

Branch: `feature/m7b-polish`, based on the M7A checkpoint `05049a3`. The work is uncommitted and has not been pushed or deployed.

## Changes and decisions

- Retained the red, charcoal and off-white editorial identity. Public typography and photography remain spacious; functional forms and committee views use compact sans-serif type. The homepage hero now blends into the page with a gradient. Optional empty announcement, event, feature and result sections collapse; the public photograph section retains an honest empty state. Cards show real authors and only photographs currently eligible for public display.
- Student upload has a keyboard-accessible picker plus drag and drop, validated previews, removal, and explicit campus/public/private choices. Existing draft recovery, retry, progress, server validation and cancellation stay in place. The profile link now opens the photographer's portfolio; editing and the picture crop are under `/student/profile/edit`.
- Committee overview uses real database metrics and authorized reports, contests and events. Contest fields are grouped into identity, window and judging sections. The overview explicitly describes page-limited lists. Existing administration permissions are unchanged.
- All user-facing timestamps in the affected contest, event, announcement, registration export and audit surfaces are rendered in `Asia/Kolkata` with an IST label. Date/time inputs use IST on create and edit; server actions convert to UTC before PostgreSQL. Database deadline comparisons remain UTC. The conversion uses a fixed +05:30 offset, valid for Asia/Kolkata, and never consults the browser timezone.

### Profile pictures

The crop editor now opens a responsive native modal with a circular preview. Drag and touch gestures reposition the image; two touch points and the mouse wheel change zoom. Arrow keys and plus/minus work on the focused preview, and a single red zoom slider remains available. The preview and server both use `avatarCrop` with the same normalized center and zoom values. Cancel discards the selection without uploading; Save uses the existing authorized endpoint. This follow-up changes only the profile picture editor, its styles and focused browser assertions.

Follow-up verification: `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test -- --run tests/avatar.test.ts` (2/2), and `npm.cmd run build` passed. The updated browser assertion covers modal cancellation, keyboard, wheel, drag and preview-to-saved pixel comparison, but could not be executed: an existing local development PostgreSQL instance already owned port 55432, so the isolated test stack could not start. Its existing services were left untouched. The prior avatar browser result below predates this modal change and is not evidence for the new interaction.

Migrations `202612210018_profile_avatars.sql` and `202612210019_avatar_attempts.sql` add a deny-by-default private avatar mapping, account-scoped rate claims, active-member checks and audited committee moderation. The existing bounded image processor decodes JPEG, PNG or WebP up to 5 MB, applies the selected square crop, strips metadata, and writes 128 px and 512 px WebP variants to the private object adapter. Originals are not stored. Object keys are never sent to browsers. The `/avatar/[username]/[variant]` proxy checks current profile visibility, membership and moderation before and after reading storage and responds `private, no-store`. No Next image optimization is used. Account, portfolio, card and comment images fall back to initials. Blind judging surfaces do not receive an avatar or photographer identity.

Replacement and deletion make old keys unreachable immediately through the proxy. The existing orphan collector removes unreferenced objects after its age threshold; failed partial writes are cleaned up. A photograph already downloaded by a viewer cannot be recalled. The local filesystem adapter remains a development implementation; durable production storage is outside this milestone.

## Verification on isolated local stack

The test stack was started with `npm.cmd run local:test`; both forward migrations applied. An initial start encountered a transient occupied loopback port and a retry succeeded. No production credentials or identities were used.

| Command | Result |
| --- | --- |
| `npm.cmd test -- --run tests/time.test.ts tests/avatar.test.ts` | 4/4 passed: IST midnight and invalid dates, crop geometry and size constraints. |
| `node --test --test-concurrency=1 integration/avatars.test.mjs integration/photography.test.mjs integration/identity.test.mjs` | 22/22 passed: live Auth, RLS and object adapter; avatar ownership, visibility, moderation, suspension, replacement, cleanup and partial writes; existing M2/M3 boundaries. |
| `npm.cmd run test:e2e -- e2e/events.spec.ts e2e/contests.spec.ts e2e/editorial.spec.ts e2e/photography.spec.ts e2e/routes.spec.ts e2e/shell.spec.ts --project=phone --output=test-results/m7b-phone-targeted` | 12/14 initially: two test locators still assumed the old homepage section and profile heading. Application behavior was correct; expectations were updated to the new semantic sections and portfolio default. |
| `npm.cmd run test:e2e -- e2e/editorial.spec.ts e2e/routes.spec.ts --project=phone --grep "creator consent\|each documented route" --output=test-results/m7b-phone-recheck` | 2/2 passed; all 14 distinct cases in the preceding phone selection passed after the test correction. |
| `npm.cmd run test:e2e -- e2e/avatars.spec.ts e2e/timezone.spec.ts --project=phone --output=test-results/m7b-final-targeted` | 2/2 passed: crop and variants, no EXIF, profile visibility withdrawal, committee moderation, comment/card display, optimizer denial, invalid file, removal, and IST create/edit from a Los Angeles browser timezone. |
| `npm.cmd run test:e2e -- e2e/polish.spec.ts --project=phone --output=test-results/m7b-polish-targeted` | Initial test locator matched the framework route announcer as well as the upload alert. Scoped the locator; 1/1 passed. Invalid dragged bytes produced no preview, valid file could be removed, campus remained the default. |
| `npm.cmd run test:e2e -- e2e/contests.spec.ts e2e/events.spec.ts --project=phone --output=test-results/m7b-ist-flows` | 2/2 passed with the browser set to America/Los_Angeles: contest and event create/edit IST fields and existing end-to-end workflows. |
| `npm.cmd run test:e2e -- e2e/routes.spec.ts e2e/shell.spec.ts --grep "each documented route\|layout accessibility and media" --output=test-results/m7b-responsive-targeted` | 8/8 passed across 1440, 768, 390 and 320 px. Documented routes, horizontal overflow and axe accessibility checks passed. |
| `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build` | All passed on the final application code. Build produced dynamic application and avatar routes; only the framework 404 was static. |

Full regression across all suites and viewports is reserved for hosted CI as requested. Hosted CI has not run for this uncommitted branch.

## Local review and rollback

### Hosted CI run #9 remediation (uncommitted)

Run #9 at `974d3ad` reported 94/104 browser checks. The private GitHub job log could not be fetched in this workspace: the GitHub connector returned 404 and the Git credential helper had no usable noninteractive credential. Local runs reproduced the affected cases and supplied their actual errors. Four identity cases first failed axe's `page-has-heading-one` on onboarding. After adding the `h1`, the same cases reached a second failure: a broad status locator matched both the avatar editor and profile form. The test now follows the portfolio's edit link and scopes the unchanged “Profile saved.” assertion to the form. All four viewport cases passed afterward.

The mobile hero gradient was still overridden at the narrow breakpoint. A local contrast run reproduced ratios of 3.66–4.46 for normal text. The final continuous gradient passed the original pixel-sampling test on all four viewports (desktop/tablet in the first local run; phone/mobile in the final run). The lowest final mobile ratio printed was above 8; the slideshow image and typography remain intact. The isolated test stack had a 100-request aggregate Auth email limit, consistent with the two late-suite HTTP 429s. Only `stack_mode=test` now sets aggregate email, OTP and verify limits to 1000; local development, demo, per-address cooldown, expiry, domain validation and all authorization checks retain their prior settings. Targeted 320 px photography/upload cases passed 4/4. This focused run does not by itself prove the entire 104-test CI run will pass.

Commands: `npm.cmd run build`, `npm.cmd run lint`, `npm.cmd run typecheck` passed; `npm.cmd run test:e2e -- e2e/identity.spec.ts --grep "real mail OTP" --output=test-results/m7b-ci9-identity-recheck` passed 4/4; `npm.cmd run test:e2e -- e2e/media.spec.ts --grep "image-backed text" --project=phone --project=mobile --output=test-results/m7b-ci9-contrast-final` passed 2/2; `npm.cmd run test:e2e -- e2e/photography.spec.ts e2e/polish.spec.ts --project=mobile --output=test-results/m7b-ci9-mobile-upload` passed 4/4. Full regression remains for hosted CI. Expected negative-origin Server Action errors were left unchanged.

For manual review, start the development stack with `npm.cmd run local:start`, then `npm.cmd run dev` in another terminal; stop the application with Ctrl+C and services with `npm.cmd run local:stop`. Use `npm.cmd run local:test` instead of `local:start` for isolated automated tests. Do not run both stacks at once; they share ports. Review sparse and populated homepage sections, 320/390/768/1440 px layouts, keyboard upload and navigation, committee cards, IST forms at midnight, public/campus/private avatars, suspension and moderation. The browser tests use a production build on port 3100 and synthetic accounts.

To back out the UI, revert the uncommitted M7B changes. Database changes require a forward corrective migration or restoration of a matching local database and object-store snapshot; do not drop the avatar table while references remain. No M2/M3 session, media authorization or PWA cache policy was changed.
