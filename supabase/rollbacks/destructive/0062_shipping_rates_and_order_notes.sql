-- DESTRUCTIVE: drops shipping_rates (135 rows). A rollback that drops a table is destructive by nature — an empty table today can hold rows tomorrow. Requires a backup and an explicit decision.
--
-- `scripts/rollback-guard.mjs` refuses to run it without --i-know-this-deletes-data, and
-- `npm run check` fails if a rollback outside this folder drops a table.
-- Undo 0062. The two order columns are dropped with the table: both arrived in the same file, and a
-- half-applied pair is what the single-transaction rule exists to prevent.
drop table if exists shipping_rates;
alter table landing_orders drop column if exists shipping;
alter table landing_orders drop column if exists notes;
