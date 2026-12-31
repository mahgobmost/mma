-- DESTRUCTIVE: drops hook_templates which holds real rows. Not for routine rollback. Requires a backup and an explicit decision.
--
-- It lives in `destructive/` on purpose: the folder is the warning. `scripts/rollback-guard.mjs`
-- refuses to run it without --i-know-this-deletes-data, and `npm run check` fails if this line
-- goes missing.
-- Rollback for 0041: drops only what 0041 added.
begin;
drop table if exists hook_templates;
drop table if exists vocab_values;
commit;
