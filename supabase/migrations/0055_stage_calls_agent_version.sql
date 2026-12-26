-- Which prompt version produced each call.
--
-- The self-improvement section says a new version has to prove it beats the one before it. That is
-- impossible while a call records the model but not the prompt: two versions look identical in the
-- table, so "did the change help" has no answer. This column is the missing key.
--
-- Additive and idempotent. Nullable on purpose: every call recorded before it exists has no version,
-- and a null is reported as "not recorded", never counted as a version.
begin;

alter table stage_calls add column if not exists agent_version_id uuid references agent_versions(id) on delete set null;

create index if not exists stage_calls_version_idx on stage_calls (agent_version_id, outcome);

comment on column stage_calls.agent_version_id is
  'The agent_versions row whose prompt produced this call. NULL on calls recorded before 0055.';

commit;
