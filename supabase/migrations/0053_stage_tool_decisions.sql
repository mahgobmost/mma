-- What a stage asked to call, and what happened to each call.
--
-- A refused call is information about the run: the stage wanted a tool it was not granted, kept its
-- text, and the run continued. Leaving it only on the in-memory result means the record disappears
-- when the request ends, and the report cannot answer "did any stage reach outside its grants?".
--
-- Additive and idempotent: a new column with an empty default, so every stored output keeps validating
-- and reads as "nothing was asked for" — which is true for every run recorded before the tool layer.
begin;

alter table stage_outputs add column if not exists tool_decisions jsonb not null default '[]'::jsonb;

comment on column stage_outputs.tool_decisions is
  'Tool calls the stage asked for: tool, effect, accepted, reason, grantFrom. Empty when the tool layer is off or nothing was asked for.';

commit;
