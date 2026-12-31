-- DESTRUCTIVE: drops chain_runs (does not exist — the file fails if run). A rollback that drops a table is destructive by nature — an empty table today can hold rows tomorrow. Requires a backup and an explicit decision.
--
-- `scripts/rollback-guard.mjs` refuses to run it without --i-know-this-deletes-data, and
-- `npm run check` fails if a rollback outside this folder drops a table.
-- rollback 0037_chain_runs — removes only what 0037 created.
drop policy if exists chain_runs_all on chain_runs;
drop table if exists chain_runs;
