# Product requirements — draft
## Context and outcomes
The Photography Club (TPC), Symbiosis Institute of Technology, Pune, currently uses a WhatsApp group of approximately 830 members. The supplied Instagram screenshot shows 1,567 followers; actual active users are unknown. Photo submissions, announcements, unsolicited promotions and contest judging are mixed together. TPC also covers college events. Faculty and committee judge contests. The secretary wants a functional long-lived official platform rather than a resume-only demo.

## Users and journeys
Public visitors discover authorized showcases, club identity, events, winners and archives. Verified students browse campus posts, upload work, maintain portfolios, enter contests and register for events. Judges evaluate assigned entries. Committee manages club activity; president, secretary and treasurer are the three leadership roles. Faculty coordinator oversees club activities. Exact authority and eligibility must be approved.

## Release 1 — pilot and launch essentials
| ID | Requirement | Acceptance |
|---|---|---|
| R01 | Public site: home, about, committee, public galleries, contests, events, contact | Anonymous visitors see only explicitly public content; real content editable by authorized staff |
| R02 | Verified student accounts, profile, optional social links | Unverified users cannot access campus content; account recovery and logout work |
| R03 | Photo posts with title/caption, category, optional camera info, multiple images | Mobile upload shows progress and failures; valid images persist; invalid/oversized files rejected; owner can edit/delete |
| R04 | Campus feed, filters, pagination and portfolios | No duplicate entries on pagination; private content never appears to unauthorized viewers |
| R05 | Per-post visibility: campus (proposed default), public, private | Visibility enforced on metadata, images, search, thumbnails and caches; withdrawal tested |
| R06 | Announcements, reporting, moderation and featured photographs | Authorized staff publish, retract, review reports and feature eligible posts; audit trail records changes |
| R07 | Contests: theme, rules, deadline, eligibility, limit, rubric, judges | Draft/publish/close transitions enforced; server clock controls deadlines; limits withstand concurrent requests |
| R08 | Private contest submissions with upload receipt and configurable edit window | Original securely retained per policy; participants cannot read others' entries; submission confirmation only after upload finalized |
| R09 | Judging: assigned judges, anonymous mode, zoom, shortlist, rubric scoring | Judges see only assigned entries; blind mode removes names, filenames and identifying metadata; scores validated and idempotent |
| R10 | Results: aggregate, resolve ties, approve, publish and archive | Published results reflect approved snapshot; no scores or identities exposed prematurely; public display requires consent |
| R11 | Committee dashboard, membership roles and audit | Unauthorized role changes rejected; no last-admin lockout; historical roles retained |
| R12 | Basic workshop/event registration | Capacity and duplicate registration enforced atomically; cancellation and attendee export authorized |

## Later releases
Comments, appreciation, bookmarks, critique mode, collections, richer notifications, shareable portfolios, social showcase queue with consent, digital exhibitions and academic-year archive. Coverage management: request → approve → assign → accept → deliver → review → complete, with restricted event albums and delivery access. QR attendance and waitlist later. Coverage is a confirmed need, but deferred from first pilot to reduce risk. No DMs, reels, followers, AI scoring, native apps, payments or finance ledger initially.

## Contest rules
Configurable rubrics and judge assignments; proposed equal-weight average of complete eligible scorecards, explicit tie resolution, immutable published result snapshots. Conflicts of interest, score weighting, disqualification and appeal process require committee approval. Blind judging cannot guarantee anonymity from recognizable images or visible watermarks; disclose this limitation.

## Adoption and success
Pilot with a small representative group; seed only consented real photos, run one official contest entirely through TPC, link from Instagram and WhatsApp, keep WhatsApp for reminders. Measure verified registrations, weekly active users, uploads, successful submissions, time spent managing contests before/after, registration completion and storage cost. Initial illustrative targets: 200 registrations, 500 photos, two completed contests and 70% reduction in admin time; validate baseline and revise with committee. No tracking beyond necessary aggregate metrics without approval.

## Open decisions
Faculty approval, email eligibility including faculty/alumni, role authority, photo licensing/consent, deletion and retention, moderation policy, contest rules, active volume, budget and institutional account ownership. User controls public visibility; other proposed policies not yet approved.
