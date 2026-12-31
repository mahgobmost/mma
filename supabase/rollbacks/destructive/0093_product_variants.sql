-- DESTRUCTIVE: drops store_variants. A rollback that drops a table is destructive by nature — an empty table today can hold rows tomorrow. Requires a backup and an explicit decision.
--
-- `scripts/rollback-guard.mjs` refuses to run it without --i-know-this-deletes-data, and
-- `npm run check` fails if a rollback outside this folder drops a table.
-- Rollback for 0093: drop the one table it created and nothing else.
--
-- No existing table is touched, so running this returns the database to exactly the shape it had
-- before 0093, whether or not a merchant typed a variant in between.

drop table if exists store_variants;

