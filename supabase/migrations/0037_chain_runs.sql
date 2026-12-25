-- 0037_chain_runs — one row per step of the fourteen, with the critique that made it v2.
--
-- Additive only: one table, its index and its RLS. Nothing existing is altered. The owner's rule
-- is that what ships is version two, after a self-critique, so the row keeps the critique and the
-- improvements next to the body: a v2 with no record of what changed is a claim, not a revision.
begin;

create table if not exists chain_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  step text not null check (step in (
    'business','market','customer','competitors','brand','positioning','messaging',
    'communication','content','creative','distribution','sales','measurement','optimization'
  )),
  body text not null,
  critique text,
  improvements jsonb not null default '[]'::jsonb,
  version int not null default 2,
  read_steps int not null default 0,
  model text,
  created_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists chain_runs_project_idx on chain_runs (project_id, step, created_at desc);

alter table chain_runs enable row level security;
drop policy if exists chain_runs_all on chain_runs;
create policy chain_runs_all on chain_runs for all using (true) with check (true);

commit;
