-- The three fields the agent builder was missing.
--
-- The spec's custom-agent section lists Memory, Validation and Tests next to the prompt. The builder
-- collected the prompt, the inputs and the success criteria, and dropped the other three on the floor —
-- so an agent could be created without saying what it remembers, what makes its answer acceptable, or
-- how anyone would know it still works.
--
-- Nullable on purpose: every version stored before this keeps validating and reads as "not recorded",
-- which is true. Additive and idempotent. Rollback: drop the three columns.
begin;

alter table agent_versions add column if not exists memory jsonb;
alter table agent_versions add column if not exists validation jsonb;
alter table agent_versions add column if not exists tests jsonb;

comment on column agent_versions.memory is
  'What this agent is expected to remember between stages. Array of strings, null when not stated.';
comment on column agent_versions.validation is
  'What makes an answer from this agent acceptable. Array of strings, null when not stated.';
comment on column agent_versions.tests is
  'How to check this agent still works. Array of strings, null when not stated.';

commit;
