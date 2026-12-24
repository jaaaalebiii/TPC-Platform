# M8 temporary photo-reference review

These eight Pinterest-sourced files are unapproved local design references.
They must not be published, uploaded, or copied to `public/`. File names below
are shortened by their numbered contact-sheet order in
`design-references/m8/preview.html`.

| Ref | File prefix | Dimensions / ratio | Composition, color and light | Suggested use |
| --- | --- | --- | --- | --- |
| 01 | `f9b7ef7a` | 736×872 / 0.84 | Empty chair and cast shadow; grainy monochrome, hard side light, strong negative space. Quiet, but less directly connected to photography. | Secondary still-life gallery composition; replace with a club-owned campus detail. |
| 02 | `cac8768a` | 736×664 / 1.11 | Three blurred faces in a high-contrast, dark multiple exposure. Visually forceful and emotionally intense. | Experimental/technique story only; unsuitable as the public homepage lead. Requires source and subject rights review. |
| 03 | `af84be25` | 1200×1755 / 0.68 | Lighthouse and chalk headland; bright cyan, saturated blue and green, mostly even daylight. Tall and scenic. | Tall landscape gallery slot after a licensed or club-owned replacement; color palette is outside the current muted direction. |
| 04 | `a38e2e04` | 474×711 / 0.67 | Two birds crossing against open pale-blue sky; clean negative space and soft daylight. | Secondary portrait-format nature frame; replace with a TPC-owned photograph. |
| 05 | `8cedaf6e` | 736×981 / 0.75 | Low-angle camera and hands beneath a canopy; warm greens, amber highlights, deep shadows and a strong lens diagonal. Explicitly signals photography. | **Best homepage hero reference.** A square crop retains the camera and canopy, though crops trim some top and lower-arm context. Use the local preview to review the current center crop. |
| 06 | `76de512c` | 600×750 / 0.80 | Solitary pedestrian in a dark urban scene, framed by a sharp beam of warm light; analog-film grain and large shadow areas. | **Best gallery alternative** and a quieter hero alternative. Composition survives a portrait crop; setting should not be presented as SIT Pune. |
| 07 | `735d25a5` | 605×756 / 0.80 | Symmetrical upward architecture around a small airplane; monochrome, graphic lines and centered focal point. | **Strong gallery anchor** in a portrait crop. Replace with licensed or club-owned architecture before public use. |
| 08 | `19b1b8cc` | 720×1247 / 0.58 | Misty mountain, bridge, figures and reflection; subdued green/gray palette with atmospheric depth. Very tall. | Full-height landscape gallery composition only. Its setting reads as a distinct non-campus region and must not imply local TPC activity. |

## Preview and crop check

Open `design-references/m8/preview.html` directly in a browser. It works
offline and shows the hero study plus an eight-image contact sheet. Responsive
screenshots were captured at 1440×1000, 768×1024 and 375×812 in the ignored
`design-references/m8/` directory. The hero reference keeps its camera and
diagonal lens in all three crops; the narrow mobile contact sheet switches to
single-column landscape crops. These are visual studies only, not production
assets.

## Local-only homepage preview

Open `http://127.0.0.1:3000/` after Next reports ready.

The homepage preview is explicitly opt-in: start Next in development with
`TPC_LOCAL_DESIGN_REFERENCES=1`. In the current local test-stack setup, also
set `TPC_MEDIA_TEST=1` so the media adapter reads the same synthetic object
namespace as the active database. In PowerShell, stop the existing Next dev
process first, then run:

```powershell
$env:TPC_LOCAL_DESIGN_REFERENCES = "1"
$env:TPC_MEDIA_TEST = "1"
npm.cmd run dev
```

Remove the variable and restart Next to return to the real-feed view.
The server route accepts only the eight fixed reference IDs, requires
`NODE_ENV=development` and a loopback Host, and returns private/no-store image
responses. The page labels the mode as local-only and renders a separate real
public-feed section below the references. The gallery still uses the existing
public-only feed and `/media` route. Reference files are never imported or
copied into `public/`; the production guard returns 404 regardless of the
opt-in variable.

## Media diagnostic and fallback

Initially, `/media` returned 404 because the active local PostgREST database
authorized the image leases while those objects existed only in
`.tpc/objects-test`; the dev app defaulted to `.tpc/objects-local`. Starting
Next with `TPC_MEDIA_TEST=1` aligned the local storage namespace. No media
authorization code or policy changed. The browser then decoded all three real
public feed images; direct media requests returned 200 with `private, no-store`.

With the local preview opt-in enabled, all eight references plus the hero
reference (#05) returned 200 as JPEGs and decoded in Chromium at 375, 768 and
1440px. No horizontal overflow was found. Invalid ID and non-loopback Host
requests returned 404. Screenshots are in the ignored `design-references/m8/`
folder. Production-mode browser E2E returned 404 for the reference route.

A direct request to the deployed Render endpoint could not connect from this
environment, so live-host status was not independently observed. M8 was not
deployed; the local production-mode guard was verified by E2E instead.

## Build isolation evidence

- `git check-ignore -v` matches the reference HTML and JPEGs under the narrow
  `design-references/m8/` ignore rule; `git ls-files -- design-references/m8`
  returns no tracked files.
- The production build compiled the API route, but reference filenames and
  image bytes are not statically imported. A production E2E request to
  `/api/local-design-reference/05` returns 404.
- No reference was copied to `public/`, Supabase or an application image
  component source.

## Rights and replacements

No source URLs, creator names, license grants or release records were supplied
with the files. Therefore all eight require licensed, public-domain with
verified terms, or club-owned replacements before any public display. Ref 02
also needs review of depicted subjects and intended context; ref 08 needs care
not to imply an unrelated location is SIT Pune. Ref 05 is only a composition
reference: replace it with a TPC-owned/approved photographer-at-work image.

The narrow `.gitignore` rule excludes `design-references/m8/`; these files stay
outside `public/`, application imports, Supabase and the production build. The
homepage remains connected to the public-only photo feed and authorized
`/media` endpoint.
