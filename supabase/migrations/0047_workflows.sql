-- A workflow a person drew: nodes, connections, and the definition the engine compiles.
--
-- The owner's spec (67 VISUAL WORKFLOW BUILDER): drag and drop, nodes of kind agent, decision,
-- approval, condition, loop, delay, webhook, api, and connections between them. The drawing is
-- stored as it was drawn; whether it may run is decided by `lib/chain/builder.ts`, not by the shape
-- of the row, so a half-finished drawing can be saved without being runnable.
begin;

create table if not exists workflows (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid,
  project_id uuid references projects(id) on delete cascade,
  name text not null default 'سير العمل',
  definition jsonb not null default '{"nodes":[],"edges":[]}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workflows_project_idx on workflows (project_id, updated_at desc);
create index if not exists workflows_ws_idx on workflows (workspace_id, updated_at desc);

-- One active workflow per project: activating a new one archives the old, never both.
create unique index if not exists workflows_one_active
  on workflows (project_id) where status = 'active' and project_id is not null;

alter table workflows enable row level security;
grant select, insert, update, delete on workflows to authenticated;

drop policy if exists workflows_read on workflows;
create policy workflows_read on workflows for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists workflows_write on workflows;
create policy workflows_write on workflows for insert to authenticated
  with check (is_workspace_editor(workspace_id));

drop policy if exists workflows_update on workflows;
create policy workflows_update on workflows for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

drop policy if exists workflows_delete on workflows;
create policy workflows_delete on workflows for delete to authenticated
  using (is_workspace_editor(workspace_id));

commit;
