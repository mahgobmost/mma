-- Rollback for 0018_stage_calls.
--
-- Drops the call log and the run totals it fed. Nothing else depends on them: the run
-- itself, its stages and its outputs stay exactly as they are.

drop table if exists stage_calls cascade;

alter table runs drop column if exists call_count;
alter table runs drop column if exists prompt_tokens;
alter table runs drop column if exists completion_tokens;
