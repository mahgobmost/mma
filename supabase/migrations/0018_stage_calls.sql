-- 0018_stage_calls — every model call is a row.
--
-- Why: "how many prompts did this run use" had no answer. The only usage field was
-- runs.cost_usd, which nothing ever wrote, so it read 0.0000 — a number that looks like
-- a measurement and is not one. Each call is recorded here, and a token count the
-- provider did not return stays NULL, never 0: an unknown amount is not a free call.
--
-- Rollback: supabase/rollbacks/0018_stage_calls.sql

create table stage_calls (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  run_id uuid not null references runs(id) on delete cascade,
  run_stage_id uuid not null references run_stages(id) on delete cascade,
  -- writer: the stage's own model. judge: the separate scorer. repair: the corrective
  -- retry after a rejected or unparseable answer.
  kind text not null check (kind in ('writer', 'judge', 'repair')),
  round int not null default 1 check (round >= 1),
  model text,
  prompt_tokens int check (prompt_tokens is null or prompt_tokens >= 0),
  completion_tokens int check (completion_tokens is null or completion_tokens >= 0),
  duration_ms int check (duration_ms is null or duration_ms >= 0),
  outcome text not null check (outcome in ('ok', 'parse_error', 'http_error')),
  error_text text,
  created_at timestamptz not null default now()
);

create index stage_calls_run_idx on stage_calls (run_id, created_at);
create index stage_calls_stage_idx on stage_calls (run_stage_id);

-- Totals live on the run and are only ever the sum of what was recorded. NULL until the
-- first call is recorded, so "no data" and "zero calls" never look the same.
alter table runs add column if not exists call_count int;
alter table runs add column if not exists prompt_tokens bigint;
alter table runs add column if not exists completion_tokens bigint;

alter table stage_calls enable row level security;

create policy sc_read on stage_calls for select
  using (is_workspace_member(workspace_id));

create policy sc_insert on stage_calls for insert
  with check (is_workspace_editor(workspace_id));

grant select, insert on stage_calls to authenticated;
grant all on stage_calls to service_role;
