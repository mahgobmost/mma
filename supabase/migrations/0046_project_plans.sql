-- The plan a project runs on, kept as a row.
--
-- The owner's spec (AI PLANNING ENGINE): no task is executed immediately, every task first
-- becomes a Project Plan — the goal understood, broken down, its dependencies estimated and its
-- execution graph drawn. The plan is stored as it was built, so a run can say what it was planned
-- against and a person can see which goal field or which piece of knowledge was missing on the day.
--
-- `plan` holds the whole object the code builds (`lib/plan/plan.ts`): phases, dependencies, graph.
-- `goal` is lifted into its own column because it is what the owner edits and what approval needs.
begin;

create table if not exists project_plans (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid,
  project_id uuid not null references projects(id) on delete cascade,
  status text not null default 'draft' check (status in ('draft', 'approved')),
  goal jsonb not null default '{}'::jsonb,
  plan jsonb not null default '{}'::jsonb,
  missing_goal_fields text[] not null default '{}'::text[],
  missing_knowledge text[] not null default '{}'::text[],
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  approved_by uuid
);

create index if not exists project_plans_project_idx on project_plans (project_id, created_at desc);
create index if not exists project_plans_ws_idx on project_plans (workspace_id, created_at desc);

-- One approved plan per project at a time: approving a new one supersedes the old, never both.
create unique index if not exists project_plans_one_approved
  on project_plans (project_id) where status = 'approved';

alter table project_plans enable row level security;
grant select, insert, update, delete on project_plans to authenticated;

drop policy if exists project_plans_read on project_plans;
create policy project_plans_read on project_plans for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists project_plans_write on project_plans;
create policy project_plans_write on project_plans for insert to authenticated
  with check (is_workspace_editor(workspace_id));

drop policy if exists project_plans_update on project_plans;
create policy project_plans_update on project_plans for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

drop policy if exists project_plans_delete on project_plans;
create policy project_plans_delete on project_plans for delete to authenticated
  using (is_workspace_editor(workspace_id));

commit;
