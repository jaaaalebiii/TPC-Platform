# M8 Phase 4B — Legacy browser test reconciliation

The previous e2e/media.spec.ts modeled the pre-M8 rotating .hero slideshow, synthetic /demo/*.webp sources, and image-backed copy overlay. M8 intentionally replaced that public homepage feature with one lead photograph from the authorized public feed. Its carousel state and transition are not supported product behavior.

## Old behavior and replacement

| Previous assertion | Disposition | Current coverage |
| --- | --- | --- |
| A decoded slide stays visible with its credit while the next slide loads. | Carousel promotion was retired. The stable loading expectation remains. | The homepage public hero test holds the /media response, checks loading state, then verifies the image decodes. |
| A late slide response cannot replace a newer selection. | Applied to the current multi-photo viewer instead of a removed carousel. | The multi-upload test blocks the second photograph, navigates back before response completion, then verifies the late response does not change the active first photograph. The phone project also tests touch controls. |
| Repeated slide failure keeps the last slide visible and retries. | Carousel-specific previous-slide retention was retired; image failure recovery remains. | The homepage hero test fails two media attempts, verifies the frame remains stable, then checks a successful decode after retry. Explore and photo-viewer failure/retry tests remain. |
| Contrast sampled text against every slideshow photograph. | Retired because the M8 homepage has no text overlay on changing images. | Homepage and Explore run Axe checks at 375, 768, and 1440px; the hero composition also checks overflow and accessible navigation. |
| A failed first slide hides its credit until the slide succeeds. | Slide-to-slide credit swapping was retired. The public post caption and photographer attribution are server-selected post data, not carousel state. | Homepage test verifies the image and caption lead to the same /photos/{id} post, and image delivery uses /media/ directly without Next optimizer URLs. |
| Gallery frame survives media failure and retry. | Retained. | Gallery recovery test checks failure message, retry query, decoded image, and unchanged media frame height. |

Private-media behavior remains covered by the existing photography E2E suite: unauthorized media requests return 404, authorized responses are private/no-store, visibility changes take effect, and optimizer URLs fail. No app security or media access code is changed by this test reconciliation.

## Genuine regression found

The new homepage hero wraps its media in a photo-detail link. Activating the retry button inside a failed frame bubbled into that link and navigated to the detail route, interrupting recovery. PhotoDisplay now stops the retry click from triggering the enclosing link and only applies completion/error signals for the current image attempt. The retry test asserts the URL stays on / through two failures and eventual successful decode. This is a UI regression, not a media authorization defect.

## Verification

Exact commands:

    npm.cmd run lint
    npm.cmd run typecheck
    npm.cmd run test
    npm.cmd run build
    npm.cmd run test:e2e -- e2e/media.spec.ts e2e/explore.spec.ts e2e/photography.spec.ts --project=desktop --workers=1
    npm.cmd run test:e2e -- e2e/photography.spec.ts --project=phone --grep "mobile-ready multiple"

The focused browser suite is the relevant full set for the public hero, Explore, photo viewer, upload/viewer transition and media recovery. Remaining M1–M7 browser projects are outside this reconciliation task.
