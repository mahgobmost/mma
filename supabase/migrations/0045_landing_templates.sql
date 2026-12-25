-- A merchant saves the page she just built as a template she can start from next time, for any
-- activity. The template stores the settings she picked, nothing about the product.
begin;
create table if not exists landing_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid,
  project_id uuid,
  name text not null,
  activity text,
  options jsonb not null default '{}'::jsonb,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists landing_templates_ws_idx on landing_templates (workspace_id, created_at desc);
alter table landing_templates enable row level security;
grant select, insert, update, delete on landing_templates to authenticated;

drop policy if exists landing_templates_read on landing_templates;
create policy landing_templates_read on landing_templates for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists landing_templates_write on landing_templates;
create policy landing_templates_write on landing_templates for insert to authenticated
  with check (is_workspace_editor(workspace_id));

drop policy if exists landing_templates_delete on landing_templates;
create policy landing_templates_delete on landing_templates for delete to authenticated
  using (is_workspace_editor(workspace_id));
commit;
