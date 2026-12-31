# Rollbacks

A rollback is not "undo the migration by number". It is the SQL that puts the database back the way it
was, written by someone who knew what was there. Two consequences follow, and both are why this folder
is arranged the way it is:

- **A rollback is bound to content, not to a number.** If a migration changed a function and the
  function has changed again since, the rollback written at the time restores a version that was never
  live. Those files are listed as unverified in `MIGRATIONS.md`; treat them as a description of what
  happened, not as something to run.
- **A rollback can destroy data.** A migration that creates a table is undone by dropping it — and a
  dropped table takes its rows with it, whatever they cost to collect.

## The one rule

A rollback file that drops a table belongs in `destructive/`. No exceptions, no row-count judgement: an
empty table today can hold rows tomorrow, and the next person reads the folder, not the history.
`scripts/rollback-guard.mjs` fails the build when a file outside `destructive/` drops a table.

## No `begin` / `commit` inside a rollback file

A rollback file is a list of statements, nothing more. The transaction belongs to whoever runs it:
`psql -1 -f <file>`, or an explicit `begin` around it in the session that decided to roll back.

This is not a style rule. A rollback file that ends in `commit` was run inside a test transaction once,
and its `commit` took the test down onto production for two minutes. `scripts/rollback-guard.mjs` now
fails the build if any file in this folder opens or closes its own transaction.

## `destructive/`

Files here drop a table that holds real rows today. They are in their own folder so that nobody reaches
one by reading the list in order:

| File | Drops |
| --- | --- |
| `0001_init_rollback.sql` | `audit_log` |
| `0008_agents_runs_rollback.sql` | `run_stages`, `stage_outputs` |
| `0018_stage_calls.sql` | `stage_calls` |
| `0030_jobs_schedules_notifications.sql` | `notifications` |
| `0041_hook_templates.sql` | `hook_templates` |
| `0068_team_invites.sql` | `workspace_invites` |
| `0094_landing_page_versions.sql` | `landing_page_versions` |

Each one starts with a `-- DESTRUCTIVE:` line naming the table. `scripts/rollback-guard.mjs` refuses to
run one without `--i-know-this-deletes-data`, and `npm run check` fails if that line goes missing.

Any other file in this folder that contains `drop table` is reported by the same script. Moving it into
`destructive/` is a decision, not a formality: check the table first.

## What is guaranteed

The migrations themselves are complete: the invariant test in `lib/repo-invariants.test.ts` fails on a
gap in the numbering, so every number from `0001` to the highest exists. The rollbacks are not held to
that standard — 69 files cover migrations whose effect is fully described, and four are marked
unverified in `MIGRATIONS.md` because they restore a copy of a function the database has since changed.
