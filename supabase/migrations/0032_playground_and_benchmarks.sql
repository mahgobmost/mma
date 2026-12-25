-- 0032_playground_and_benchmarks — trying a prompt, and proving a change is better.
--
-- Additive only. Two ideas: a prompt can be run on its own and compared (playground), and every
-- agent change has to score at least as high as the version it replaces (benchmark).
begin;

create table if not exists prompt_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  agent_key text,
  prompt_text text not null,
  model text not null,
  output_text text,
  tokens_in integer,
  tokens_out integer,
  duration_ms integer,
  -- What a person thought of it. A playground run with no rating is still a run.
  rating integer check (rating between 1 and 5),
  note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists prompt_runs_project_idx on prompt_runs (project_id, created_at desc);

create table if not exists benchmark_cases (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  kind text not null check (kind in ('research','copywriting','media_buying','brand','positioning','messaging','offers','analytics')),
  name text not null,
  input text not null,
  -- What a good answer must contain. Kept as data so a case can be edited without a deploy.
  expectations jsonb not null default '[]'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists benchmark_cases_kind_idx on benchmark_cases (workspace_id, kind);

create table if not exists benchmark_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  case_id uuid not null references benchmark_cases(id) on delete cascade,
  agent_key text,
  version integer,
  score numeric,
  passed boolean,
  output_text text,
  created_at timestamptz not null default now()
);
create index if not exists benchmark_runs_case_idx on benchmark_runs (case_id, created_at desc);

alter table prompt_runs enable row level security;
alter table benchmark_cases enable row level security;
alter table benchmark_runs enable row level security;

create policy prompt_runs_select on prompt_runs for select using (is_workspace_member(workspace_id));
create policy prompt_runs_write on prompt_runs for insert with check (is_workspace_editor(workspace_id));
create policy benchmark_cases_select on benchmark_cases for select using (is_workspace_member(workspace_id));
create policy benchmark_cases_write on benchmark_cases for insert with check (is_workspace_editor(workspace_id));
create policy benchmark_runs_select on benchmark_runs for select using (is_workspace_member(workspace_id));
create policy benchmark_runs_write on benchmark_runs for insert with check (is_workspace_editor(workspace_id));

commit;
