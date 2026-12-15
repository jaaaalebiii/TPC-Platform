# Agent engineering contract
Read AGENTS.md and the documentation relevant to the current task before implementation. Treat confirmed requirements as binding and proposals as provisional. Work autonomously within the requested milestone: plan, implement complete vertical slices, test, fix and document. Do not ask for routine implementation approvals. Escalate only consequential policy, cost, destructive data or scope decisions. Use conservative reversible defaults locally.

- Inspect existing code and git status; preserve unrelated changes. Do not commit, push, merge or deploy without authorization.
- Keep a modular monolith, strict TypeScript, consistent components, versioned migrations and reproducible setup. Pin dependencies; verify current official documentation and compatibility. Avoid needless dependencies.
- Enforce authorization server-side and database policies where applicable; deny by default. No client-only permission checks. Never expose service credentials, private submissions or GPS metadata.
- Validate inputs and file contents; implement quotas, rate limits, pagination, loading, empty, error and retry states. No fake buttons, hardcoded production identities, dummy persistence or silent failures. Seed fixtures explicitly marked as synthetic.
- Run baseline checks before modifications when available. Add tests for success, failures, adversarial access and regressions. Do not weaken assertions, skip required checks or hide failures. Use real local database integration tests for access controls.
- Run lint, typecheck, unit, integration, E2E, migration and build checks as applicable. Report exact commands, outcomes and untested areas. Never claim a check passed if it was not run.
- Keep credentials in environment variables; provide .env.example with placeholders only. Never use production data or credentials in local/preview tests.
- Do not perform destructive migrations, buy services, change privacy policy or deploy without explicit approval. Maintain accessibility, responsive layouts and keyboard navigation.
- Update docs and decision log. At milestone end report files, actual working workflows, tests, screenshots if available, risks, manual verification steps and rollback instructions. Stop at the milestone boundary, not after each small task.

## Resource Efficiency

- Read AGENTS.md and only documentation relevant to the current task.
- Inspect relevant files and Git diffs rather than repeatedly scanning the entire repository.
- Reuse existing implementations and verified results where the code has not changed.
- Run targeted tests during iterative development.
- Run the full applicable regression suite at milestone completion.
- Avoid repeatedly rebuilding unchanged application code.
- Batch related edits and verification commands where practical.
- Avoid unnecessary web searches for established information available in the repository.
- Do not generate lengthy implementation plans for routine tasks.
- Do not produce redundant documentation or repeat existing technical explanations.
- Keep progress updates concise.
- Limit final chat reports to 150–200 words.
- Use detailed documentation only for significant architectural decisions, security findings and reproducibility requirements.
- Focus independent reviews on changed code, affected dependencies and relevant security boundaries.

Never sacrifice correctness, security, meaningful test coverage or honest reporting to reduce resource consumption.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
