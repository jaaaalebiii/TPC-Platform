# TPC — The Photography Club
Draft v0.1 | December 2026 | Not yet approved by the club.

M2 adds institutional email codes, profiles and committee membership management. Use synthetic identities only. Local Supabase Auth, Mailpit, PostgreSQL and PostgREST must run for account workflows. From the Git root run npm ci, then npm run local:start. Once ready, run npm run dev in another terminal. Visit http://127.0.0.1:3000 and read the code at http://127.0.0.1:55434. Windows requires Ubuntu WSL 2. Linux x86-64 is supported directly.

M3 adds the photography feed, portfolios and uploads with private local object storage. See [M3 setup, verification and rollback](docs/M3.md), [M2 identity and security](docs/M2.md) and [M1 remediation](docs/M1-REMEDIATION.md). Read `AGENTS.md` before contributing. The logo is supplied by the club secretary. Confirm permission before public deployment.

See [M4 competition management](docs/M4.md) for contest setup, private submissions, assigned judging and publishing results.

Documents: PRD (scope), ARCHITECTURE (proposed implementation), DATABASE (logical model), DESIGN_SYSTEM (visual direction), SECURITY (policy), TESTING (quality gates), ROADMAP (delivery), DECISIONS (open questions). If these conflict, stop and document the discrepancy; do not silently invent policy.
