# Logical data model — proposed
Use UUID primary keys, UTC timestamps, foreign keys and explicit indexes; use campus timezone Asia/Kolkata for display. Define migrations and RLS tests before exposing data.

| Table | Principal fields / relationships |
|---|---|
| profiles | auth user ID, unique username, display name, bio, status, portfolio visibility |
| social_links | profile, platform, validated URL |
| roles / user_roles | role, user, assigned_by, start/end, scope where applicable |
| posts | owner, caption, title, category, visibility, moderation state, timestamps |
| media | owner, object keys, state, format, size, dimensions, checksum, purpose, retention |
| post_media | post, media, position; unique position |
| contests | creator, rules, opens_at, closes_at, state, entry limit, blind flag, scoring config |
| contest_judges | contest, judge, conflict status; unique pair |
| rubric_items | contest, label, max score, weight |
| submissions | contest, entrant, media, anonymous ID, state, timestamps |
| scorecards / scores | submission, assigned judge, status; unique judge/submission; unique criterion/scorecard |
| results | contest, version, approved_by, published_at, immutable ranking snapshot |
| events / registrations | event capacity, dates, state; unique event/student registration |
| announcements | author, audience, content, state, publication time |
| reports / moderation_actions | reporter, target, reason, status, authorized action |
| features / consents | post, feature period, consent scope, granted/revoked timestamps |
| audit_log | actor, action, target, sanitized change metadata, time |
| upload_sessions / media_jobs | owner, reservation, expiry, status, attempt count, idempotency key |

Later: collections, comments, reactions, bookmarks, coverage_requests, assignments, delivery_albums, academic_years. Do not create speculative tables until required.

Constraints: unique usernames and role assignments; nonnegative capacity and size; valid open/close ordering; valid state transitions in service/database; score bounds; transactional entry limits and registration capacity (locking or equivalent). Prevent cross-owner media attachment. Index published feed by visibility/state/time/id; index owner posts, contest entries, assigned judges and event registration. Never expose raw submissions or join identities in blind judge API; use purpose-built projection and private media authorization. RLS must prevent bypass via direct API access. Audit role changes, moderation, contest transitions and result approval. Decide retention/deletion semantics before production.
