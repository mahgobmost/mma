-- 0008_agents_runs — run engine data model, exactly as the approved plan lists it
-- (agents · agent versions · runs · run_stages · stage_outputs).
-- Agents: the spec defines 23, each with the 21-field contract; a run walks them
-- in dependency order, so stage_no is bounded by the roster size, not by 12.
-- The state machines are enforced here, not only in the client: an invalid
-- transition must fail at the database even if a future UI forgets to check.
-- Quality thresholds are NOT hardcoded here; the QA gate reads settings
-- (qa.pass_threshold) so a number in code can never silently become the rule.

create type run_mode as enum ('full', 'single_stage', 'asset');
create type run_status as enum ('queued', 'running', 'paused_approval', 'failed', 'done', 'canceled');
create type run_stage_status as enum ('pending', 'running', 'done', 'stale', 'rejected', 'flagged');

-- ---------- agents ----------

create table agent_definitions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  key text not null,
  name text not null,
  order_no int not null,
  is_builtin boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (workspace_id, key)
);

-- The agent contract from the spec is 21 mandatory fields; they are versioned
-- with the prompt so a new prompt version can never inherit a stale contract.
create table agent_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  agent_definition_id uuid not null references agent_definitions(id) on delete cascade,
  version int not null,
  mission text,
  business_goal text,
  role text,
  inputs jsonb not null default '[]'::jsonb,
  reads_from_brand_brain jsonb not null default '[]'::jsonb,
  writes_to_brand_brain jsonb not null default '[]'::jsonb,
  frameworks_used jsonb not null default '[]'::jsonb,
  thinking_process jsonb not null default '[]'::jsonb,
  validation jsonb not null default '[]'::jsonb,
  retry_rules jsonb not null default '[]'::jsonb,
  approval_rules jsonb not null default '[]'::jsonb,
  output_schema jsonb not null default '[]'::jsonb,
  confidence_rules jsonb not null default '[]'::jsonb,
  escalation_rules jsonb not null default '[]'::jsonb,
  success_criteria jsonb not null default '[]'::jsonb,
  failure_criteria jsonb not null default '[]'::jsonb,
  dependencies jsonb not null default '[]'::jsonb,
  logging jsonb not null default '[]'::jsonb,
  owner text,
  source_text text, -- the user's own spec wording for this agent
  system_prompt text, -- compiled later by the prompt registry, never hand-written
  is_active boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (agent_definition_id, version)
);

-- one active prompt version per agent, enforced by the database
create unique index agent_versions_one_active on agent_versions (agent_definition_id) where is_active;

-- ---------- runs ----------

create table runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  mode run_mode not null default 'full',
  status run_status not null default 'queued',
  started_at timestamptz,
  finished_at timestamptz,
  cost_usd numeric(10,4) not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index runs_project_idx on runs (project_id, created_at desc);
create index runs_status_idx on runs (status) where deleted_at is null;

create table run_stages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  run_id uuid not null references runs(id) on delete cascade,
  stage_no int not null check (stage_no between 1 and 23),
  agent_key text not null,
  status run_stage_status not null default 'pending',
  score numeric(3,1) check (score is null or (score >= 0 and score <= 10)),
  rounds int not null default 0 check (rounds between 0 and 2),
  started_at timestamptz,
  finished_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (run_id, stage_no)
);

create table stage_outputs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  run_stage_id uuid not null references run_stages(id) on delete cascade,
  claims jsonb not null default '[]'::jsonb,
  missing jsonb not null default '[]'::jsonb,
  assumptions jsonb not null default '[]'::jsonb,
  body text,
  self_score jsonb,
  next_action text,
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (run_stage_id)
);

-- ---------- state machines ----------

create or replace function guard_run_transition() returns trigger language plpgsql as $$
begin
  if old.status is distinct from new.status then
    if not (
      (old.status = 'queued'          and new.status in ('running','canceled','failed')) or
      (old.status = 'running'         and new.status in ('paused_approval','done','failed','canceled')) or
      (old.status = 'paused_approval' and new.status in ('running','canceled','failed')) or
      (old.status in ('failed','canceled') and new.status = 'queued')
    ) then
      raise exception 'invalid_run_transition:%->%', old.status, new.status;
    end if;
  end if;
  if new.status = 'running' and new.started_at is null then new.started_at := now(); end if;
  if new.status in ('done','failed','canceled') then new.finished_at := coalesce(new.finished_at, now()); end if;
  new.updated_at := now();
  return new;
end $$;

create trigger runs_transition_guard before update on runs
  for each row execute function guard_run_transition();

create or replace function guard_run_stage_transition() returns trigger language plpgsql as $$
begin
  if old.status is distinct from new.status then
    if not (
      (old.status = 'pending'  and new.status in ('running','stale')) or
      (old.status = 'running'  and new.status in ('done','rejected','flagged')) or
      (old.status = 'done'     and new.status in ('stale','rejected')) or
      (old.status = 'rejected' and new.status = 'running') or
      (old.status = 'flagged'  and new.status = 'running') or
      (old.status = 'stale'    and new.status = 'running')
    ) then
      raise exception 'invalid_stage_transition:%->%', old.status, new.status;
    end if;
  end if;
  if new.status = 'running' then
    new.started_at := coalesce(new.started_at, now());
    new.rounds := least(old.rounds + 1, 2);
  end if;
  if new.status in ('done','rejected','flagged') then new.finished_at := coalesce(new.finished_at, now()); end if;
  new.updated_at := now();
  return new;
end $$;

create trigger run_stages_transition_guard before update on run_stages
  for each row execute function guard_run_stage_transition();

-- editing a stage marks every later stage stale, so an old output is never
-- presented as if it were produced from the current inputs
create or replace function stale_later_stages() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- second guard against recursion, independent of the trigger WHEN clause
  if pg_trigger_depth() > 1 then return new; end if;
  if new.status = 'done' and old.status is distinct from 'done' then
    update run_stages
       set status = 'stale', updated_at = now()
     where run_id = new.run_id and stage_no > new.stage_no and status = 'done';
  end if;
  return new;
end $$;

-- WHEN keeps the cascade from re-entering itself: the nested update only ever
-- writes status = 'stale', which never satisfies the condition again.
create trigger run_stages_stale_later after update on run_stages
  for each row when (new.status = 'done' and old.status is distinct from 'done')
  execute function stale_later_stages();

-- ---------- tenant columns, RLS, grants ----------

create trigger set_tenant_agent_definitions before insert or update on agent_definitions
  for each row execute function set_tenant_columns();
create trigger set_tenant_agent_versions before insert or update on agent_versions
  for each row execute function set_tenant_columns();
create trigger set_tenant_runs before insert or update on runs
  for each row execute function set_tenant_columns();
create trigger set_tenant_run_stages before insert or update on run_stages
  for each row execute function set_tenant_columns();
create trigger set_tenant_stage_outputs before insert or update on stage_outputs
  for each row execute function set_tenant_columns();

alter table agent_definitions enable row level security;
alter table agent_versions enable row level security;
alter table runs enable row level security;
alter table run_stages enable row level security;
alter table stage_outputs enable row level security;

create policy ad_all on agent_definitions for all
  using (is_workspace_member(workspace_id)) with check (is_workspace_editor(workspace_id));
create policy av_all on agent_versions for all
  using (is_workspace_member(workspace_id)) with check (is_workspace_editor(workspace_id));
create policy runs_all on runs for all
  using (is_workspace_member(workspace_id)) with check (is_workspace_editor(workspace_id));
create policy rs_all on run_stages for all
  using (is_workspace_member(workspace_id)) with check (is_workspace_editor(workspace_id));
create policy so_all on stage_outputs for all
  using (is_workspace_member(workspace_id)) with check (is_workspace_editor(workspace_id));

grant select, insert, update, delete on agent_definitions, agent_versions, runs, run_stages, stage_outputs to authenticated;
grant all on agent_definitions, agent_versions, runs, run_stages, stage_outputs to service_role;
