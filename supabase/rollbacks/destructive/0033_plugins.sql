-- DESTRUCTIVE: drops plugin_runs · plugins (113 rows). A rollback that drops a table is destructive by nature — an empty table today can hold rows tomorrow. Requires a backup and an explicit decision.
--
-- `scripts/rollback-guard.mjs` refuses to run it without --i-know-this-deletes-data, and
-- `npm run check` fails if a rollback outside this folder drops a table.
-- rollback 0033_plugins — removes only what 0033 created.
drop policy if exists plugin_runs_all on plugin_runs;
drop policy if exists plugins_all on plugins;
drop table if exists plugin_runs;
drop table if exists plugins;
