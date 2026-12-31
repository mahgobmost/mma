-- DESTRUCTIVE: drops experiment_variants · experiments. A rollback that drops a table is destructive by nature — an empty table today can hold rows tomorrow. Requires a backup and an explicit decision.
--
-- `scripts/rollback-guard.mjs` refuses to run it without --i-know-this-deletes-data, and
-- `npm run check` fails if a rollback outside this folder drops a table.
-- rollback 0034_experiments — removes only what 0034 created.
drop policy if exists experiment_variants_all on experiment_variants;
drop policy if exists experiments_all on experiments;
drop table if exists experiment_variants;
drop table if exists experiments;
