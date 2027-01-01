<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project rules beyond Next.js

- **No fabricated data.** A number or claim with no source goes to `missing_information`; the checks live in `lib/runs/tagging.ts`, `text-quality.ts` and `source-quality.ts`.
- **Every new feature is off by default** and named in `docs/ops/settings.md` with the file that reads it. With the setting absent, behaviour is exactly what it was.
- **Screens that open with a session need four states**: loading, empty, error, data. An empty screen that shows zeros instead of "not measured" is a bug.
- **The smoke test discovers routes from `app/`** (`scripts/smoke-routes.mjs`), so a new screen is compared without anyone editing a list.
- **Two copies of one fact is a defect waiting to happen.** `catalog.ts` vs `agent_catalog`, `/orders` vs `/track`. When you find a fact duplicated, **remove one** — never sync them. The survivor is the copy the running system reads, not the copy that is convenient to edit.
