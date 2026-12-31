-- DESTRUCTIVE: drops hook_library (does not exist — the file fails if run). A rollback that drops a table is destructive by nature — an empty table today can hold rows tomorrow. Requires a backup and an explicit decision.
--
-- `scripts/rollback-guard.mjs` refuses to run it without --i-know-this-deletes-data, and
-- `npm run check` fails if a rollback outside this folder drops a table.
-- Rollback for 0040: drops only what 0040 added.
drop table if exists hook_library;
