-- 0034_experiments — A/B testing: a hypothesis, two or more variants, and what actually happened.
--
-- Additive only: two new tables, their indexes and their RLS. Nothing existing is altered,
-- nothing is dropped, and no row is touched. S43 asks for A/B testing; a test that cannot
-- record its own numbers is an opinion, so a variant keeps impressions and conversions and
-- the winner is computed from them, never typed in by hand.
begin;

create table if not exists experiments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  name text not null,
  hypothesis text,
  metric text not null default 'conversion_rate',
  status text not null default 'draft' check (status in ('draft','running','decided','abandoned')),
  winner_label text,
  decided_at timestamptz,
  decision_note text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index experiments_project_idx on experiments (project_id, created_at desc) where deleted_at is null;

create table if not exists experiment_variants (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  experiment_id uuid not null references experiments(id) on delete cascade,
  label text not null,
  content text not null,
  impressions int not null default 0 check (impressions >= 0),
  conversions int not null default 0 check (conversions >= 0),
  created_by uuid,
  created_at timestamptz not null default now(),
  constraint variant_conversions_within_impressions check (conversions <= impressions),
  unique (experiment_id, label)
);
create index experiment_variants_experiment_idx on experiment_variants (experiment_id);

alter table experiments enable row level security;
alter table experiment_variants enable row level security;

create policy experiments_all on experiments for all
  using (workspace_id in (select workspace_id from memberships where user_id = auth.uid() and deleted_at is null))
  with check (workspace_id in (select workspace_id from memberships where user_id = auth.uid() and deleted_at is null));

create policy experiment_variants_all on experiment_variants for all
  using (workspace_id in (select workspace_id from memberships where user_id = auth.uid() and deleted_at is null))
  with check (workspace_id in (select workspace_id from memberships where user_id = auth.uid() and deleted_at is null));

grant select, insert, update, delete on experiments, experiment_variants to authenticated;
grant all on experiments, experiment_variants to service_role;

commit;
