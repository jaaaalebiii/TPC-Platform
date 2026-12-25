# Decision log

## 2026-12-14 • M1 implementation • Engineering

Use Next.js App Router, strict TypeScript, Tailwind tokens, local Fontsource fonts, Vitest and Playwright. The original nested location has been superseded by the remediation below. The npm lockfile pins resolution. ESLint 9 is deprecated but matches the installed React plugin peer range. Recheck compatibility before upgrading.

Static public previews with generated imagery let the club inspect navigation without accounts, personal data or services. No route grants privileges. Move protected content out of static generation before connecting real data. Defer service workers, storage and identity selection. These reversible engineering choices leave institutional policy open.

## 2026-12-14 ? Independent M1 review remediation ? Engineering

Consolidate the single app at the Git root. Use explicit pages and per-area layouts to allow independent caching and authorization decisions in M2. Navigation is typed against Next routes and the test contract is maintained separately. Keep synthetic records under src/fixtures and private data outside these public modules. Use stable activity identifiers, validated URL filters and decoded photo transitions. Use a directly owned Node child for browser tests to avoid shell teardown dependencies on Windows. See [verification evidence](M1-REMEDIATION.md).

## 2026-12-14 - M2 decisions

Product owner confirmed exact sitpune.edu.in institutional verification using six-digit email OTP, verified registration, a student default, equal administrative authority for President, Secretary and Treasurer with distinct titles, and profile visibility controlled by each member. Alumni eligibility and faculty account rules remain undecided. No special eligibility paths or claims of institutional approval.

Engineering chose passwordless Supabase Auth over HTTP on an isolated local stack, one-hour non-refreshing app sessions, private-by-default profiles with campus and public options, and separate development and test clusters. These are local implementation defaults. No hosted service, deployment, real email delivery, upload or new institutional policy is authorized. M1 static account previews and the prototype switcher are superseded. See [M2](M2.md).

## 2026-12-15 - M3 decisions

Use private filesystem objects behind an adapter for isolated local development. Check current visibility on every media request. Publish only decoded and optimized still JPEG, PNG and WebP variants. Default new posts to campus visibility. See [M3](M3.md) for quota accounting, cleanup and revocation limits.

The review remediation disables framework image optimization and keeps permanent permalink IDs independent of owner-scoped upload operations. See [M3 review remediation](M3-REMEDIATION.md).

## 2026-12-16 - M4 decisions

Use explicit contest assignments, blind judging by default, complete equal-weight judge scorecards, an audited order for tied entries and a private original store. Keep consent separate from participation and protect published ranking snapshots. These local engineering defaults leave institutional eligibility and retention open. See [M4](M4.md).

## 2026-12-21 - M5 decisions

Keep editorial feature consent separate from photograph visibility. Capture of the Day follows the Asia/Kolkata calendar. Announcements use server-side publication time and audience checks. Committee moderators can dismiss reports, hide content and restore it with recorded reasons. See [M5](M5.md) for the local implementation and verification.

## 2026-12-21 - M6 decisions

Use FIFO waitlists and capacity-safe event mutations. Scheduled club events are publicly discoverable with registration restricted to verified accounts. Reuse consented public photographs as posters and restrict participant exports to committee members. M4/M5 consolidated independent review is explicitly deferred until M7. See [M6](M6.md).

## 2026-12-21 - M7A security decisions

Only the latest audited hide of a photograph or comment may be restored from its report. A dismissal cannot reverse another report's hide. Nonlocal application origins require explicit server-only Auth and data service URLs with HTTPS outside loopback and no credentials in the URL. This is configuration hardening, not deployment approval; durable media, gateway authentication and production operations remain unresolved. See [M7 security review](M7-SECURITY.md).

## 2026-12-21 - M7B presentation and timezone decisions

Use Asia/Kolkata for all displayed and edited club times while retaining UTC storage and deadline enforcement. Profile pictures inherit profile visibility, with a separate committee moderation flag and private, no-store variants. Keep public showcases editorial and functional administration compact. See [M7B](M7B.md).

## 2026-12-23 - M8 Phase 2 members showcase

No approved public committee directory exists. Use a separate curated module for supplied preview names and titles; require explicit public approval before showing portrait, social, interests or profile-link fields. Do not treat beta identities or the private committee directory as public content. Use CSS hex clipping and native controls, with a simplified stacked mobile layout and reduced-motion support. See [M8 Members](M8-MEMBERS.md).

## 2026-12-23 - M8 Phase 3 editorial homepage

Replace the fixture slideshow with the existing public-only photo feed and continue rendering each image through the visibility-checking media endpoint. Use existing public editorial and event sources for notices, published results and events. Keep home content empty states explicit; do not invent activity when public data is absent. See [M8 Homepage](M8-HOMEPAGE.md).

## 2026-12-23 - M8 Phase 3B temporary design references

Unapproved reference photographs stay in an ignored local directory and are served only through a fixed-ID, loopback, development-only endpoint behind an explicit opt-in. Production and the normal homepage path always use the real public media pipeline. Do not copy reference bytes into `public/`, application imports, Supabase or a deployable artifact. See [M8 reference review](M8-REFERENCE-REVIEW.md).

## 2026-12-23 - M8 Phase 3D typography

Use Bricolage Grotesque for display, IBM Plex Sans for body and controls, Newsreader selectively for photographic/editorial details, and IBM Plex Mono for factual publication metadata. Self-host Latin WOFF2 assets with `next/font/local`, keep copy proposals separate from applied copy, and avoid making every emphasis a terracotta italic. See [M8 typography](M8-TYPOGRAPHY.md).

## 2026-12-24 - M8 Phase 4 Explore and photo viewing

Keep Explore on the existing public-only feed, URL-backed filters and authorized `/media` endpoint. Add editorial composition at the presentation layer only. Keep photo detail data and permissions server-loaded; use a responsive client viewer for navigation and recovery without optimizing or caching media. See [M8 Explore](M8-EXPLORE.md).

## 2026-12-21 - Isolated Windows demonstration launcher

The ZIP launcher uses the existing local services, migrations, OTP and media pipeline with a separate `demo` credential file, database instance identifier and object namespace. It refuses occupied fixed loopback ports rather than attaching to a developer stack. Synthetic identities and content are stable across launches; reset requires typed confirmation and removes only that demo namespace. See [Quickstart](../QUICKSTART.md).

## Stakeholder decisions
Confirmed: TPC name and logo; SIT Pune; about 830 group members; college-wide participation; official public website desired; students choose visibility; faculty and committee judge; club covers events; solo/team possible; college funding uncertain; use Codex for implementation with quality gates.

Proposed (reversible locally): PWA/mobile-first; modular monolith; Next.js/Postgres/Supabase; private storage; campus-default posts; public opt-in; configurable blind judging; no paid services; feature-sized milestones. Do not treat these as stakeholder-approved.

Open before live use: alumni/faculty eligibility; institutional approval/account ownership; budget and storage provider; actual usage; rubric aggregation/ties/conflicts; role succession and authority beyond M2; consent/licensing/retention/deletion; moderation escalation; image limits and HEIC support; COD meaning; event eligibility and delivery access; official brand assets. Record decision, owner, date, rationale and consequences here when resolved.
