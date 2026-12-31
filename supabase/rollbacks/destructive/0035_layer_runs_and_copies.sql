-- DESTRUCTIVE: drops copy_drafts (330 rows) · layer_runs. A rollback that drops a table is destructive by nature — an empty table today can hold rows tomorrow. Requires a backup and an explicit decision.
--
-- `scripts/rollback-guard.mjs` refuses to run it without --i-know-this-deletes-data, and
-- `npm run check` fails if a rollback outside this folder drops a table.
-- rollback 0035_layer_runs_and_copies — removes only what 0035 created.
drop policy if exists copy_drafts_all on copy_drafts;
drop policy if exists layer_runs_all on layer_runs;
drop table if exists copy_drafts;
drop table if exists layer_runs;
