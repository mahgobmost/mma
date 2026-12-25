-- 0030_jobs_schedules_notifications — the work that outlives one request.
--
-- Additive only: three new tables, their indexes and their RLS. Nothing existing is altered,
-- nothing is dropped, and no row is touched. The queue, the scheduler and the notification
-- feed are what the platform was missing: a stage ran inside the request that asked for it,
-- nothing repeated on a clock, and nothing told anyone a run had finished or failed.
begin;

-- The queue. One row per unit of work; `run_after` is when it becomes eligible, `priority`
-- orders it, `attempts`/`max_attempts` bound the retries, and `last_error` keeps the reason.
create table if not exists jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  run_id uuid references runs(id) on delete set null,
  kind text not null check (kind in ('research','strategy','assets','optimization','report','export','autofill')),
  status text not null default 'queued' check (status in ('queued','running','done','failed','canceled')),
  priority integer not null default 100,
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  run_after timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  last_error text,
  payload jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists jobs_ready_idx on jobs (status, run_after, priority) where status = 'queued';
create index if not exists jobs_workspace_idx on jobs (workspace_id, created_at desc);

-- The scheduler. A row says what to do and when it is next due; the worker reads `next_run_at`.
create table if not exists schedules (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  kind text not null check (kind in ('weekly_optimization','competitor_scan','trend_scan','brand_health','campaign_audit','analytics_refresh','report_generation','knowledge_sync')),
  cadence text not null check (cadence in ('hourly','daily','weekly','monthly')),
  timezone text not null default 'Africa/Cairo',
  enabled boolean not null default true,
  next_run_at timestamptz not null default now(),
  last_run_at timestamptz,
  payload jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists schedules_due_idx on schedules (enabled, next_run_at);

-- The notification feed. One row per thing worth telling a person; `channel` says where it goes,
-- `status` says whether it went. Nothing here sends anything by itself.
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  channel text not null default 'in_app' check (channel in ('in_app','email','whatsapp','slack')),
  event text not null check (event in ('research_complete','qa_failed','approval_needed','budget_warning','performance_drop','optimization_ready','run_finished','run_failed')),
  title text not null,
  body text,
  status text not null default 'pending' check (status in ('pending','sent','failed','read')),
  sent_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on notifications (user_id, status, created_at desc);

alter table jobs enable row level security;
alter table schedules enable row level security;
alter table notifications enable row level security;

create policy jobs_select on jobs for select using (is_workspace_member(workspace_id));
create policy jobs_write on jobs for insert with check (is_workspace_editor(workspace_id));
create policy jobs_update on jobs for update using (is_workspace_editor(workspace_id));
create policy schedules_select on schedules for select using (is_workspace_member(workspace_id));
create policy schedules_write on schedules for insert with check (is_workspace_editor(workspace_id));
create policy schedules_update on schedules for update using (is_workspace_editor(workspace_id));
create policy notifications_select on notifications for select using (is_workspace_member(workspace_id));
create policy notifications_write on notifications for insert with check (is_workspace_editor(workspace_id));
create policy notifications_update on notifications for update using (is_workspace_member(workspace_id));

commit;
