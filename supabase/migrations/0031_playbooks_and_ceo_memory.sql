-- 0031_playbooks_and_ceo_memory — the two memories the platform was missing.
--
-- Additive only: two new tables with their indexes and RLS. Nothing existing is altered.
--
-- `playbooks` is how a company turns what it learned into something reusable: an SOP, a decision
-- rule, a campaign template, a media-buying play. `ceo_memory` is the level above it: goals,
-- vision, risks and priorities that every decision has to align with. Both are written by people,
-- and agents read them — which is why neither is a column inside the brand brain.
begin;

create table if not exists playbooks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  kind text not null check (kind in ('sop','framework','decision_rule','best_practice','campaign_template','sales_playbook','creative_playbook','media_buying_playbook')),
  title text not null,
  body text not null,
  -- What makes it trustworthy: where it came from, and what it was proven on.
  source text,
  evidence text,
  tags text[] not null default '{}',
  status text not null default 'active' check (status in ('draft','active','retired')),
  version integer not null default 1,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists playbooks_kind_idx on playbooks (workspace_id, kind, status);

create table if not exists ceo_memory (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  kind text not null check (kind in ('vision','long_term_strategy','annual_goal','quarterly_goal','risk','priority','company_goal')),
  statement text not null,
  -- A goal without a number and a date is a wish; both are optional because not every risk has one.
  metric text,
  target numeric,
  due_on date,
  status text not null default 'active' check (status in ('active','met','missed','dropped')),
  source text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ceo_memory_kind_idx on ceo_memory (workspace_id, kind, status);

alter table playbooks enable row level security;
alter table ceo_memory enable row level security;

create policy playbooks_select on playbooks for select using (is_workspace_member(workspace_id));
create policy playbooks_write on playbooks for insert with check (is_workspace_editor(workspace_id));
create policy playbooks_update on playbooks for update using (is_workspace_editor(workspace_id));
create policy ceo_memory_select on ceo_memory for select using (is_workspace_member(workspace_id));
create policy ceo_memory_write on ceo_memory for insert with check (is_workspace_editor(workspace_id));
create policy ceo_memory_update on ceo_memory for update using (is_workspace_editor(workspace_id));

commit;
