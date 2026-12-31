-- DESTRUCTIVE: drops ceo_memory · playbooks. A rollback that drops a table is destructive by nature — an empty table today can hold rows tomorrow. Requires a backup and an explicit decision.
--
-- `scripts/rollback-guard.mjs` refuses to run it without --i-know-this-deletes-data, and
-- `npm run check` fails if a rollback outside this folder drops a table.
-- Rollback for 0031. Drops only what 0031 created.
drop policy if exists ceo_memory_update on ceo_memory;
drop policy if exists ceo_memory_write on ceo_memory;
drop policy if exists ceo_memory_select on ceo_memory;
drop policy if exists playbooks_update on playbooks;
drop policy if exists playbooks_write on playbooks;
drop policy if exists playbooks_select on playbooks;
drop table if exists ceo_memory;
drop table if exists playbooks;
