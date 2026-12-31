-- DESTRUCTIVE: drops stage_calls which holds real rows. Not for routine rollback. Requires a backup and an explicit decision.
--
-- It lives in `destructive/` on purpose: the folder is the warning. `scripts/rollback-guard.mjs`
-- refuses to run it without --i-know-this-deletes-data, and `npm run check` fails if this line
-- goes missing.
-- Rollback for 0018_stage_calls.
--
-- Drops the call log and the run totals it fed. Nothing else depends on them: the run
-- itself, its stages and its outputs stay exactly as they are.

drop table if exists stage_calls cascade;

alter table runs drop column if exists call_count;
alter table runs drop column if exists prompt_tokens;
alter table runs drop column if exists completion_tokens;
