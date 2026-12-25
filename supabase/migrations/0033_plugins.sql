-- 0033_plugins — a place where a capability that is not a stage can live.
--
-- Additive only: two new tables, their indexes and their RLS. Nothing existing is altered,
-- nothing is dropped, and no row is touched. S13 asks for plugins: connectors and tools an
-- agent can call that are not one of the twenty stages. A plugin is a named capability with
-- its own config; every call it makes is recorded, so a plugin that silently stopped working
-- is visible instead of being assumed healthy.
begin;

-- The registry. `key` is stable and unique per workspace, `kind` says what sort of thing it
-- is (source · channel · tool · exporter), and `config` holds non-secret settings only —
-- a secret lives in the environment or the vault, never in a row a signed-in user can read.
create table if not exists plugins (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  key text not null,
  name text not null,
  kind text not null check (kind in ('source','channel','tool','exporter')),
  description text,
  config jsonb not null default '{}'::jsonb,
  enabled boolean not null default false,
  is_builtin boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (workspace_id, key)
);
create index plugins_workspace_idx on plugins (workspace_id) where deleted_at is null;

-- Every call. `ok` is what actually happened, not what was hoped for: a plugin that returned
-- an error is a failed row with the error text kept, so the dashboard can count it.
create table if not exists plugin_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  plugin_id uuid not null references plugins(id) on delete cascade,
  run_id uuid references runs(id) on delete set null,
  ok boolean not null,
  duration_ms int check (duration_ms is null or duration_ms >= 0),
  input jsonb,
  output jsonb,
  error_text text,
  created_at timestamptz not null default now()
);
create index plugin_runs_plugin_idx on plugin_runs (plugin_id, created_at desc);

alter table plugins enable row level security;
alter table plugin_runs enable row level security;

create policy plugins_all on plugins for all
  using (workspace_id in (select workspace_id from memberships where user_id = auth.uid() and deleted_at is null))
  with check (workspace_id in (select workspace_id from memberships where user_id = auth.uid() and deleted_at is null));

create policy plugin_runs_all on plugin_runs for all
  using (workspace_id in (select workspace_id from memberships where user_id = auth.uid() and deleted_at is null))
  with check (workspace_id in (select workspace_id from memberships where user_id = auth.uid() and deleted_at is null));

grant select, insert, update, delete on plugins, plugin_runs to authenticated;
grant all on plugins, plugin_runs to service_role;

commit;
