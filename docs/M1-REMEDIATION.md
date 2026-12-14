# Independent M1 review remediation

> Historical M1 record. For the current local stack, routes, setup and verification use [M2](M2.md).

14 December 2026 • Windows • Engineering

**Verdict — local M1 remediation passed.** All P0 code changes have local evidence. The remote Linux workflow and independent re-review remain external gates. The application is suitable for M2 engineering preparation, with no authorization for live data.

## Scope and baseline

The review was a conditional pass. This cycle keeps the photography identity and all 18 synthetic destinations. It adds no login, role simulation, persistence, backend, institutional policy, deployment or infrastructure. All pages still expose only public preview material.

The pre-change working tree included a modified engineering contract, README and decision log and untracked M1 source. The Git base was 66c0780f77670a9557faeb08e195e62f15b01593. The base contains only the blueprint. The existing unit suite passed 2/2. A production Chromium probe before changes saw H1 followed by H3 at /contests. Holding /demo/wind.webp showed 04 / 04 and Into the Wind with an incomplete image. Aborting that request exposed zero retry controls. The independent review recorded 2.20 and 3.70 minimum institutional label contrast at 320 and 390 pixels respectively.

## Findings and corrections

| Review | Implementation and evidence |
|---|---|
| HIGH-01, MEDIUM-06 | Removed the catch-all, static path generator and shared content dispatcher. Individual Next pages compose the public group, student and admin destinations. Each area has its own nested server layout. Next typedRoutes, noUncheckedIndexedAccess and exactOptionalPropertyTypes are enabled. Navigation carries explicit paths and student icons. Each area declares its own landing URL. Programme types are stable identifiers. Notices live directly in their page files. |
| MEDIUM-01 | Hero.tsx keeps a decoded visible frame while a different keyed image loads. Image, ordinal, credit and title change in a single render. Completion is conditional on the exact requested object. Canceled requests cannot overwrite a later choice. Accessible status announces a pending load. |
| MEDIUM-02 | Media.tsx provides shared alert and Retry controls. The first failed slide shows no credit. Later failures preserve the old photograph and attribution. Gallery failure reserves the original aspect ratio. Tests abort initial and later loads, retry through two failures and verify decoded dimensions. |
| MEDIUM-03 | Programme renders H2 on standalone listings and H3 under the home calendar H2. Explicit heading assertions cover both public and student listings. Axe scans the complete route contract. |
| MEDIUM-04 | A dark backing covers the actual text and controls independently of image highlights. The hero punctuation was lightened. Browser tests sample composited background pixels with foreground glyphs hidden. |
| MEDIUM-05, LOW-05 | tests/acceptance.ts independently fixes the 18 required URLs, areas, labels and content. Unit tests compare navigation to that contract and compare the catalogue to a deep copy. Production tests verify named headings, active links, notices, HTTP status, keyboard traversal, gallery identities, absence of forms and observed request methods during page loads. This last check only covers the observed requests. |
| LOW-01 | Category uses validated query values with history replacement. Tests exercise invalid values, Back and Forward. |
| LOW-02 | Fixture records include intrinsic dimensions. Gallery images use Next responsive sizing. Hero sources are the bounded 762 × 506 WebPs. Better desktop source resolution and the authorized media pipeline remain M3 work. |
| LOW-03 | Outer shell, preview markup, programme and figure composition are server components. Client boundaries cover navigation state, interactive image loading, slideshow and URL filters. Only synthetic fixtures may enter this client bundle. |
| LOW-04, LOW-06 | Announcements, features and profiles explicitly state unavailability. Navigation targets have a 44px minimum in each dimension and rendered bounds are asserted. |
| INFO-01, INFO-02 | Moved the app and preserved documents, branding and assets at Git root. Removed CI subdirectory assumptions. Original logo blob 1d41d7058fac44a6eed540fe1ddc098079d07f56 matches HEAD. No changes to repository history or staging. Expect deleted nested paths and new root files until staged together. Review all untracked files before any authorized commit. |
| INFO-03 | The prior shell-based Playwright server sometimes survived a run on Windows. e2e/server.ts checks port availability, directly spawns Next under Node, waits for HTTP readiness and terminates only its own child on setup failure or teardown. It waits for child exit. No system-wide process termination is used. |

## Verification method

Windows PowerShell, Node 22.17.1, npm 10.9.2, Next 16.5.1, TypeScript 5.9.3, Vitest 4.1.12 and Playwright 1.66.0. The installed Next layout and typed route guides were checked before implementation. No framework version changes were required.

To exercise uncommitted files without touching the repository index, a separate temporary bare Git directory used the project as its work tree. An explicit allowlist of the app, tests, workflow, documents, branding, environment template and configuration was indexed there. Git checkout-index --all --prefix exported that index to an empty temporary directory without node_modules, .next, local environment or test artifacts. The last retry fix and test typing were refreshed through that temporary index before the final checks. This exercises the proposed files locally. A hosted checkout of a future commit remains unverified.

Commands from the project root or isolated export

```powershell
npm.cmd ci
npm.cmd ls --depth=0
npm.cmd audit --fetch-retries=0
npm.cmd audit --audit-level=high
npx.cmd playwright install chromium --only-shell
$env:NEXT_TELEMETRY_DISABLED='1'
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
git diff --check
```

The two audit invocations were run at the root and isolated export respectively. Git diff and npm ls ran at the root. CI runs the same gates on Ubuntu, installs browser system dependencies and retains failure output for seven days. The CI workflow has not been dispatched. Only the local Git-ignored editor hook runtime under .github/modernize/.runtime is excluded from application lint in addition to generated outputs.

### Failures found during verification

- The first expanded run passed 50/52. A desktop locator became detached during replacement of the static gallery fallback. The test now waits for the interactive filter group before measuring the frame.
- A mobile trace showed HTTP 400 and “url parameter is not allowed” for a retry carrying a query inside the optimizer URL. Normal requests retain responsive optimization. Retry fetches the small synthetic WebP directly with a fresh URL. The test verifies the fallback source, successful decode and unchanged frame height. This strategy applies only to the public fixtures.
- Type checking caught the new image assertion using a generic element type. The assertion now specifies HTMLImageElement.
- The isolated browser run passed 48/52 after the direct retry fix. All four remaining failures compared a relative src attribute with the absolute URL set by the image component. The assertion now compares the resolved DOM src property to the exact same-origin URL including the query string, in addition to checking image visibility, decoded width and geometry.
- npm ci reproduced the npm ls extraneous markers for @emnapi/runtime, @img/sharp-wasm32 and tslib. They come with the clean install. No manual node_modules edits or new direct dependencies were used. ESLint 9 remains deprecated pending compatible plugin updates.

## Evidence

- Clean npm installation at both locations succeeded with 410 packages added. Both audit commands reported zero known vulnerabilities. Browser installation completed successfully using the installed Chromium headless shell.
- ESLint with zero warnings allowed, Next type generation, strict TypeScript, Vitest (3/3) and the production build all passed. The build listed the 18 explicit URLs and framework output (20 static pages generated). The previous catch-all no longer exists.
- In the temporary export only, replacing /student/profile with /student/settings in src/routes.ts caused the independent route test to fail while the count remained 18. Restoring the original file returned npm.cmd test to 3/3.
- A local Node development probe used node --experimental-strip-types and Next in dev mode on 127.0.0.1:3178. It fetched the independent manifest and checked for an H1. All 18 paths returned 200. /student/unknown returned 404. This was a route smoke check, not a second browser matrix.
- Both git diff --check in the repository and the temporary index's cached diff whitespace check passed. The original index remains untouched.
- Final root npm.cmd run test:e2e completed 52/52 in 2.5 minutes with two workers and no manual shutdown. Each of the four Chromium projects ran 13 cases. All 72 route and viewport combinations passed content, navigation, overflow and axe checks. The three area entry points had 12 additional screenshot and axe checks. No axe violations were reported. The unknown URL tests verify 404 responses only.
- In the isolated export, npm.cmd run test:e2e -- --grep "gallery recovery" rechecked the four previously failing cases after the URL assertion correction. All 4 passed in 5.8 seconds. The final full 52-case rerun was at the root. The isolated rerun started immediately on the same port. A subsequent Node net.createServer bind to 127.0.0.1:3100 succeeded and closed. This confirms unattended Windows teardown across runs. The original environmental cause remains uncertain.

### Contrast sampling

For each slide, e2e/media.spec.ts records computed foreground colors and bounding boxes, hides text in a screenshot, then computes relative luminance using linearized sRGB. The brightest background pixel within each sampled text rectangle gives the minimum ratio. The limits are 4.5 for the institutional label, counter and credit text and 3 for the large title and punctuation. The table reports normal / large minimum ratios. This is a regression check for the current synthetic media and supported Chromium widths, not a WCAG certification.

| Width | First Light | Crossing Lines | Last Bus Home | Into the Wind |
|---|---|---|---|---|
| 320 | 10.01 / 6.86 | 7.49 / 5.47 | 7.52 / 8.17 | 6.11 / 7.85 |
| 390 | 9.91 / 6.86 | 7.73 / 5.64 | 6.22 / 8.43 | 10.40 / 6.87 |
| 768 | 12.03 / 8.90 | 8.36 / 6.25 | 10.26 / 6.75 | 9.63 / 5.31 |
| 1440 | 11.34 / 8.78 | 9.19 / 6.33 | 10.32 / 5.89 | 9.63 / 5.56 |

## Before connecting protected data

All preview HTML is static and accessible anonymously. The area switcher grants no access. Future server-only data modules must authorize the authenticated actor and target near each operation, use private caching rules, and be backed by versioned migrations and RLS. Test direct anonymous and cross-owner denials against a local database. No database, API, migration or policy tests apply to M1. Confirm institutional eligibility, role authority and account ownership with the appropriate stakeholders. Confirm logo permission and photo consent before any public release.

## Manual review and rollback

Use [setup and route checklist](M1.md). Review desktop, tablet and phone screenshots in test-results/shell-layout-accessibility-and-media-*/ after a run. Verify Tab, Escape, focus restoration, gallery history and failed loads on a throttled connection. Check 200% zoom, screen readers, physical Android and iOS, landscape and safe areas. Firefox, WebKit, load budgets, private media processing and PWA cache behavior remain outside this run.

Stop the local process before rollback. Preserve a copy of uncommitted work. The original HEAD lacks M1 application files, so a hard reset cannot reconstruct the previous prototype. Restore a saved pre-remediation working tree if needed, or reverse the relocation and restore the earlier source from a local backup. After an authorized merge use a reviewed revert. No persistent state needs reversal.
