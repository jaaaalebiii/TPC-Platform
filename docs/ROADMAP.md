# Delivery milestones
M0: blueprint, committee review, user research and decisions log. Exit: scope agreed or explicitly provisional.
M1: application foundation and responsive UI shell, design tokens, routes, local setup, CI, test harness, synthetic fixtures. Exit: runnable build, working navigation, checks pass, no fake production features. Prototype labels visible.
M2: auth, profile, permissions and RLS. Exit: verified access and direct API denial tests.
M3: image pipeline, uploads, feed, portfolios and visibility. Exit: complete mobile upload and privacy workflow, retry and quota tests.
M4: contests, submissions, judging, results. Exit: complete end-to-end contest using multiple judges, concurrency and blind-mode tests.
M5: public website, announcements, moderation, features and committee dashboard. Exit: staff can update public content without code, private content inaccessible.
M6: basic events/workshops; exit: capacity-safe registrations and authorized exports.
M7: hardening, institutional setup, pilot and fixes, including the deferred consolidated M4/M5 independent review. Exit: testing/release checklist, feedback and faculty/committee approval.
M8: official launch; monitor usage and costs. Later: coverage assignments, archives, collections, critique and social queue; prioritize with actual feedback.

Work in feature-sized milestones, not individual functions. After each, independent review and remediation before merge. No dates or staffing assumed. Pilot may occur earlier on isolated staging; do not call an incomplete app production-ready.
