-- Project assets, with a version chain instead of an overwrite.
--
-- The spec's Workspace object lists Assets and says everything is versioned. So a replacement is a
-- new row pointing at the lineage's first row, one version higher: the current asset is the highest
-- live version, and the history is still there.
begin;

create table if not exists project_assets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid,
  project_id uuid references projects(id) on delete cascade,
  kind text not null default 'other' check (kind in ('image','document','video','other')),
  name text not null,
  url text not null,
  mime text,
  byte_size bigint,
  version integer not null default 1 check (version >= 1),
  parent_asset_id uuid references project_assets(id) on delete set null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists project_assets_project_idx on project_assets (project_id, created_at desc);
create index if not exists project_assets_lineage_idx on project_assets (parent_asset_id);

alter table project_assets enable row level security;
grant select, insert, update, delete on project_assets to authenticated;

drop policy if exists project_assets_read on project_assets;
create policy project_assets_read on project_assets for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists project_assets_write on project_assets;
create policy project_assets_write on project_assets for insert to authenticated
  with check (is_workspace_editor(workspace_id));

drop policy if exists project_assets_update on project_assets;
create policy project_assets_update on project_assets for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

commit;
