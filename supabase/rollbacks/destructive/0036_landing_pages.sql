-- DESTRUCTIVE: drops landing_pages (42 rows). A rollback that drops a table is destructive by nature — an empty table today can hold rows tomorrow. Requires a backup and an explicit decision.
--
-- `scripts/rollback-guard.mjs` refuses to run it without --i-know-this-deletes-data, and
-- `npm run check` fails if a rollback outside this folder drops a table.
-- rollback 0036_landing_pages — removes only what 0036 created.
drop policy if exists landing_pages_all on landing_pages;
drop table if exists landing_pages;
