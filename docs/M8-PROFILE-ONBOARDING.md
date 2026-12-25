# M8 Phase 5C — Profile onboarding

## Experience and boundaries

The first-profile state at `/student/profile` now uses a scoped responsive split composition: the existing `ProfileForm` remains the sole form and retains its fields, native constraints, server action, validation responses and redirect. Returning profile owners and the dedicated edit route keep their existing presentation and behavior.

The right panel uses the repository's existing camera/canopy reference only when `TPC_LOCAL_DESIGN_REFERENCES=1` in development. It is labelled as an unapproved local design reference and loaded through the existing loopback-only, private/no-store route. Otherwise the panel renders a CSS viewfinder fallback; no demo or unlicensed image is shipped as an onboarding asset.

The one-shot phrase starts when an `IntersectionObserver` reports the viewfinder in view. A small client component reveals the 23 characters over roughly 2.65 seconds and blinks a restrained cursor while typing. A separate visually hidden complete sentence is present for assistive technology. Reduced motion shows the full phrase and disables the camera and focus motion. There is no sound control or autoplay audio. The profile server action redirects immediately after a successful save, so this phase does not insert a shutter transition or delay that could interfere with the existing redirect.

## Verification

`npm.cmd run test:e2e -- e2e/profiles.spec.ts e2e/avatars.spec.ts --project=desktop --workers=1` passed 3/3. The browser test checks required-field validation, successful server-action redirect, reduced-motion behavior, screen-reader phrase, axe checks, horizontal overflow and screenshots at 375, 768 and 1440 pixels. It samples increasing character counts, verifies the fallback zoom settles from 1.04 to 1.00, checks that typing in the form does not restart the phrase, and confirms that mobile/tablet typing waits for viewfinder visibility. The production-mode browser confirms the local reference endpoint returns 404 and that no audio element is present. The avatar/profile test continues to cover profile visibility, empty portfolios and avatar behavior.

Using the already-running development server at `127.0.0.1:3000` with `TPC_LOCAL_DESIGN_REFERENCES=1`, Playwright decoded the local camera/canopy reference and sampled: 0 characters / 1.04 scale at entry; 10 characters / 1.00111 scale at 850 ms; and 23 characters / 1.00 scale when settled. Under reduced motion it observed all 23 characters, `transform: none`, and `animation-name: none`. Start, progress and settled screenshots are saved in ignored `test-results/onboarding-motion/` artifacts. This local image is an unapproved design reference and is not included in production assets.

`npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run test` (9 files, 26 tests), and `npm.cmd run build` passed. `git diff --check` passed. Screenshot artifacts are under the ignored `test-results/` directory. The existing development-only image branch was exercised through the already-running local development server.

## Limitations

No production-approved onboarding photograph was found among the tracked assets. The default panel is therefore intentionally image-free. The opt-in camera reference remains unsuitable for public deployment. No authentication, database, media or hosting behavior was changed.
