# M8 Phase 3D — typography system

The public homepage, About page and Members page now use four semantic font
roles. Bricolage Grotesque leads display headings; IBM Plex Sans carries body
copy, navigation and controls; Newsreader is reserved for photographic titles
and one About hero passage; IBM Plex Mono marks genuine frame, issue and date
details. Public palette and layout behavior remain in their page modules.

Fonts use `next/font/local` from `src/app/fonts.ts`. Latin variable WOFF2 files
and the exact Fontsource package OFL files are under `src/app/fonts/`:

- `@fontsource-variable/bricolage-grotesque` 5.3.2 — weight 200–800.
- `@fontsource-variable/ibm-plex-sans` 5.3.1 — weight 100–700.
- `@fontsource-variable/newsreader` 5.3.1 — weight 200–800.
- `@fontsource/ibm-plex-mono` 5.3.2 — regular 400 for concise metadata.

The former Space Grotesk and Instrument Serif package dependencies were
removed. Bricolage and Plex Sans are preloaded; Newsreader and Plex Mono are
not preloaded and load when a page uses those roles. `display: swap` and
Next.js fallback metric adjustment keep text available during loading.

No public-page copy was changed. Copy options for review:

| Existing line | Possible alternative |
| --- | --- |
| “Every frame tells a story.” | “SIT Pune, seen differently.” |
| “A way of seeing.” | “Look again at this place.” |
| “The collective behind the camera.” | “People who notice the details.” |
| “Every perspective belongs in the frame.” | “Bring your point of view.” |

These options avoid adding history, participation claims or achievements.
They remain proposals and require editorial approval before use.

## Verification

The font files and modules are locally self-hosted; no runtime font provider is
contacted. On 2026-12-23, lint, typecheck and production build passed. The
focused Playwright command
`npm.cmd run test:e2e -- e2e/typography.spec.ts e2e/home.spec.ts e2e/about.spec.ts e2e/members.spec.ts --project=desktop`
passed 7/7 tests. The typography test visited all three pages at 375px, 768px
and 1440px, confirmed the relevant local fonts loaded, checked heading and
document overflow, kept layout shift below 0.1, ran axe with no violations and
captured full-page screenshots in ignored `test-results/` output. Existing
member keyboard/reduced-motion and media retry/privacy checks passed in the
same run. Home and About content entrance motion no longer animates opacity,
avoiding transient contrast loss while retaining a small transform reveal.

Authentication, data, media, access rules and deployment configuration are
outside this change. No headline or public copy was changed; the table above is
for editorial review only. The local-only photography preview directory stays
ignored and separate from the new production font files.
