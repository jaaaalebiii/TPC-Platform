# M1 final independent verification

> Historical M1 record. For the current local stack, routes, setup and verification use [M2](M2.md).

14 December 2026 · Windows · **CONDITIONAL PASS**

**M1 can be committed for review.** Include the root files and removal of the old nested paths together. **M2 engineering can begin locally with synthetic data.** Hold merge approval until hosted Linux CI passes on the actual commit. Eligibility and authority decisions remain open before real accounts or protected data are connected.

## Evidence boundary

I compared the original review and its pre-remediation source and tests with the current files and [remediation record](M1-REMEDIATION.md). Git HEAD `66c0780f77670a9557faeb08e195e62f15b01593` contains only the nested blueprint. The earlier implementation was untracked, so a tracked diff alone cannot establish test preservation.

I enumerated the proposed files with `git ls-files -o --exclude-standard`, reviewed the list and copied all 68 root files, including dotfiles and CI, into an empty temporary directory. SHA-256 comparisons found no differences in those inputs. This excludes the subsequent review document. No existing dependencies, environment settings, browser outputs or build directories were copied. The logo blob matched HEAD at `1d41d7058fac44a6eed540fe1ddc098079d07f56`. The original index remained untouched. No code edits, commit or deployment.

## P0 disposition

| Original priority | Independent result and evidence |
|---|---|
| 1. Attribution under delay | **Closed.** `src/components/Hero.tsx:9–73,112–125` separates the requested and visible slide. Completion checks request identity. `e2e/media.spec.ts:8–63` holds a response, checks the previous decoded source, ordinal, title and credit, then releases it. The late-response test retained the newer selection at all four widths. |
| 2. Failure and retry | **Closed.** `src/components/Media.tsx:6–51` and `Hero.tsx:86–97` expose alerts and retry. Initial failure, two consecutive failures, eventual recovery and gallery frame height passed in `e2e/media.spec.ts:64–119,221–231`. An extra 390px probe aborted Crossing Lines. First Light and Mira Sen stayed together until Retry displayed Crossing Lines and Dev Kale. |
| 3. Heading hierarchy | **Closed.** `src/components/Programme.tsx:7–19` uses H2 on standalone listings and H3 under the home calendar. All four formerly failing routes passed article-heading assertions and axe. A separate home probe returned both activity names under article H3s. |
| 4. Hero contrast | **Closed for the tested fixtures.** `src/app/globals.css:198–200,482–497` backs the text and changes the punctuation colour. `e2e/media.spec.ts:122–219` samples the composited backdrop with glyphs hidden. All 16 slide/width combinations exceeded the 4.5 normal and 3 large text thresholds. |
| 5. Independent route expectations | **Closed.** `tests/acceptance.ts:1–66` declares the 18 paths, areas, labels and content without imports. `tests/demo.test.ts:22–35` checks navigation against them. `e2e/routes.spec.ts:5–84` exercises HTTP responses, headings, content, active links, synthetic labels, dimensions, axe and Enter navigation. A renamed destination would fail the expected path check even with 18 distinct links. |
| 6. Regression tests | **Closed.** All 13 browser cases ran in each of four projects. See comparison below. No source mutations were performed to replay the earlier failing implementation. |
| 7. Clean install and CI | **Local checks closed, hosted gate open.** Full suite passed from fresh dependencies with automatic shutdown. `.github/workflows/ci.yml:7–30` uses the root lockfile, Ubuntu, Node 22.17.1, audit, build, browser installation and failure artifacts. `git remote -v` returned no entries. No actual committed checkout or hosted workflow result was available. |

### Lowest observed contrast across the four photographs

| Width | Normal text | Large text |
|---|---:|---:|
| 320 | 6.11 | 5.47 |
| 390 | 6.22 | 5.64 |
| 768 | 8.36 | 5.31 |
| 1440 | 9.19 | 5.56 |

The two previously affected combinations were 6.11 for normal text on Into the Wind at 320px and 6.22 on Last Bus Home at 390px. These are minimums across sampled normal-text regions. Axe reported no violations in 72 route/viewport scans plus 12 entry-page scans. This does not certify assistive technology, real devices, zoom or future photographs.

## Architecture and regression checks

- **HIGH-01 and MEDIUM-06 closed for M1.** The production build enumerated 18 concrete URLs. No catch-all, path generator or shared page dispatcher remains. Each of `src/app/(public)`, `src/app/student` and `src/app/admin` has its own server `layout.tsx:1–4`. `src/routes.ts:10–46` defines explicit landing URLs, typed destinations and associated student icons. `next.config.ts:3` and `tsconfig.json:5–7` enable typed routes, strict checking, indexed-access and optional-property checks.
- The app is at Git root. Server shell and figure composition are separate from interactive navigation and media. Only fictional records are supplied by `src/fixtures/demo.ts:1–60`. Public static rendering remains intentional. The selector confers no privileges. The direct retry path in `Media.tsx:35–44` is acceptable only for these bounded public assets.
- **No weaker original assertions identified.** Both original unit cases retain the Street identities, invalid input, count, slug uniqueness, URL format and distinct-path assertions. The new deep comparison covers Street and invalid input before All. The old route loop moved into `e2e/routes.spec.ts:5–61` with its previous guarantees and stronger independent expectations. `e2e/shell.spec.ts:3–77` retains 404, skip focus, wraparound, filter counts, escape focus, role switching, image decode, screenshots and axe checks. No disabled tests, suppressed axe rules or configured retries found. The longer timeout is scoped to the expanded 18-page scan. Soft assertions still fail the test.
- Additional touch probes against the isolated production server at 390px checked both galleries with a direct Portrait query, Landscape, Street and All. Exact titles and counts matched 1/1/2/4, visible images decoded and resetting preserved an unrelated query parameter. The suite also exercised invalid input and Back/Forward. Three extra unknown paths under root, student and admin returned 404 with a home link. Expected console failures accompanied deliberate request abortion and 404s. No unexpected errors appeared in this probe. Its first directory change failed due to path escaping, so the extra browser client used the workspace Playwright installation against the isolated server. The full test suite used the clean installation.
- **No new regression observed within scope.** The earlier minor 404 focus inconsistency remains (`src/app/not-found.tsx:4` lacks the normal main landmark's focus target). This was outside P0. Request-method checks cover observed page loads only. Browser emulation leaves human screen-reader, physical device and cross-engine checks open.

## Independently executed checks

Windows PowerShell, Node 22.17.1, npm 10.9.2, Next 16.5.1. Application commands ran in the isolated copy with Next telemetry disabled. The installed Chromium headless shell was reused.

| Command or probe | Result |
|---|---|
| `git status --short`, `git diff --cached --stat`, `git diff --check` | Nested deletions and root additions as expected, empty index diff, no tracked whitespace diagnostics. Untracked additions are outside the diff check. |
| `npm.cmd ci --offline --no-audit` | Sandbox cache access failed with EPERM. Retried with permitted cache access below. |
| `npm.cmd ci` | 410 packages added, 417 audited. ESLint 9.39.5 deprecation warning persists. |
| `npm.cmd audit --audit-level=high` | Exit 0, zero known vulnerabilities reported. |
| `npm.cmd run lint`, `npm.cmd run typecheck` | Both exited 0. Zero-warning ESLint and Next type generation plus TypeScript succeeded. |
| `npm.cmd test` | 3/3 passed. |
| `npm.cmd run build` | Exit 0, 20 static outputs including framework output, all 18 expected routes listed. |
| `npm.cmd run test:e2e` | Exit 0, 52/52 in 1.2 minutes, two workers. Chromium at 320, 390, 768 and 1440px. |
| `npm.cmd run test:e2e -- --grep "gallery recovery"` | Exit 0, 4/4 in 5.0 seconds. Node TCP bind to 127.0.0.1 port 3100 succeeded after both runs without intervention. |
| Inline Node development HTTP probe on port 3187 | Independent list of 18 paths returned 200 and H1 markup. Admin unknown returned 404. This was a development smoke check only. |

## Remaining decisions

1. Commit the reviewed file set together and require the hosted workflow to pass before merge. The local evidence supports a commit. It cannot establish what a future checkout includes.
2. Begin M2 engineering using isolated synthetic identities. Confirm institutional eligibility, role authority and account ownership before real access. Follow `docs/DECISIONS.md:9–19` and `docs/M1.md` on keeping protected content outside static previews.
3. Before connecting protected data, implement server-side checks at each operation, private cache handling, versioned migrations and RLS. Demonstrate direct anonymous, cross-owner and revoked-role denial against local services. None of those M2 controls exists or was tested in M1.
