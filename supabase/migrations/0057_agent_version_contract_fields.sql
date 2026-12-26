-- The rest of the agent contract, as fields instead of prose.
--
-- The spec's agent contract lists Validation, Retry, Approval and Escalation. Until now those lived as
-- sentences inside the stage order, so nobody could ask an agent "what is your retry rule" and get an
-- answer that came from the agent rather than from a paragraph in a prompt file.
--
-- Nullable on purpose: a version that has not stated them reads as "not stated", and the stage order is
-- exactly what it was before. Additive and idempotent. Rollback: drop the three columns.
begin;

alter table agent_versions add column if not exists retry jsonb;
alter table agent_versions add column if not exists approval jsonb;
alter table agent_versions add column if not exists escalation jsonb;

comment on column agent_versions.retry is 'What this agent does when its answer is rejected. Array of strings, null when not stated.';
comment on column agent_versions.approval is 'What this agent may not do without a human. Array of strings, null when not stated.';
comment on column agent_versions.escalation is 'When this agent stops and asks instead of guessing. Array of strings, null when not stated.';

commit;
