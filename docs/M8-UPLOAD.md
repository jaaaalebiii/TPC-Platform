# M8 Phase 7A — Student upload workspace

The student upload page now uses a scoped warm-paper darkroom layout with a responsive contact sheet, clearly separated caption/category/audience controls, and a distinct publish/status area. Public, campus-only and private choices and the default campus-only setting are unchanged. The file picker remains a real, keyboard-focusable file input presented as a Browse files control; the existing drop target continues to accept files.

## Existing upload lifecycle preserved

- The current flow accepts one to five JPEG, PNG or WebP still images, at no more than 20 MB each. The browser validates content signatures/dimensions, rejects animation, enforces the existing 24 megapixel and 10,000-pixel-per-side caps, hashes the originals and decodes them before creating previews. The server performs its existing authoritative checks and strips sensitive metadata.
- Preview images use temporary object URLs and are rendered with natural aspect ratio and contain behavior. URLs are revoked when selection changes, an item is removed, or the component unmounts. Only original files are uploaded.
- Recovery persists an account-scoped operation identifier in local storage; image bytes and credentials are not persisted there. On reload the existing server draft is reconciled, and missing originals must be reselected in the original order. Draft discard, retry, cancellation, duplicate-submit guard and published-response recovery are unchanged.
- XHR byte progress is shown from transport events; processing and publishing are announced as named states. No fabricated percentage is introduced for server-side processing.

## Verification

- `npm.cmd run lint` — passed.
- `npm.cmd run typecheck` — passed.
- `npm.cmd run build` — passed.
- `npm.cmd run test` — 9 files, 26 tests passed.
- `npm.cmd run test:e2e -- e2e/polish.spec.ts e2e/photography.spec.ts --project=desktop --workers=1` — 4/4 passed. Coverage includes drag rejection and valid image decoding/removal, default visibility, responsive overflow and Axe checks, interrupted upload recovery, successful multi-image and PNG uploads, cancellation, malformed/oversized image rejection, and existing upload authorization/storage behavior.
- E2E screenshots: ignored local artifacts `test-results/m8-upload/upload-375.png`, `upload-768.png`, and `upload-1440.png`. The selected frame in these captures is a synthetic local fixture, not a production photography asset.
- `git diff --check` — passed.

No upload API, server action, database, authentication, session, privacy, storage, size/type limit or deployment configuration changed.
