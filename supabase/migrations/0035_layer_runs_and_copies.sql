-- 0035_layer_runs_and_copies — where a generated thing lives after it is generated.
--
-- Additive only: two new tables, their indexes and their RLS. Nothing existing is altered and
-- no row is touched. Two rules from the owner make this necessary: a layer must read the layer
-- above it instead of re-running it, and an output that is not stored is a lost output.
begin;

create table if not exists layer_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  layer text not null check (layer in ('market_research','brand_strategy','positioning_messaging','communication_strategy','content_strategy','creative_strategy')),
  body text not null,
  read_layers int not null default 0,
  evidence_count int not null default 0,
  model text,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index layer_runs_project_idx on layer_runs (project_id, layer, created_at desc);

create table if not exists copy_drafts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  batch int not null default 1,
  channel text not null default 'generic',
  hook text not null,
  body text not null,
  cta text not null,
  core_promise text,
  violations text[] not null default '{}'::text[],
  created_by uuid,
  created_at timestamptz not null default now()
);
create index copy_drafts_project_idx on copy_drafts (project_id, created_at desc);

alter table layer_runs enable row level security;
alter table copy_drafts enable row level security;

create policy layer_runs_all on layer_runs for all
  using (workspace_id in (select workspace_id from memberships where user_id = auth.uid() and deleted_at is null))
  with check (workspace_id in (select workspace_id from memberships where user_id = auth.uid() and deleted_at is null));

create policy copy_drafts_all on copy_drafts for all
  using (workspace_id in (select workspace_id from memberships where user_id = auth.uid() and deleted_at is null))
  with check (workspace_id in (select workspace_id from memberships where user_id = auth.uid() and deleted_at is null));

grant select, insert, update, delete on layer_runs, copy_drafts to authenticated;
grant all on layer_runs, copy_drafts to service_role;

commit;
