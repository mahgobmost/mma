-- MMA 0001_init — core tenancy, clients, projects, brand brain (append-only), audit
create extension if not exists pgcrypto;

create type claim_tag as enum ('FACT','INFERENCE','ASSUMPTION','MISSING');
create type confidence_level as enum ('high','medium','low');
create type member_role as enum ('owner','editor','viewer');
create type project_status as enum ('draft','running','waiting_approval','done');
create type approval_status as enum ('pending','approved','rejected');
create type approval_type as enum ('positioning','publish','spend','offer_change','tag_promotion');

create table workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  plan text not null default 'free',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  created_by uuid references auth.users(id),
  deleted_at timestamptz
);

create table memberships (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role member_role not null default 'owner',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  created_by uuid references auth.users(id),
  deleted_at timestamptz,
  primary key (workspace_id, user_id)
);

create table settings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  key text not null,
  value jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  created_by uuid references auth.users(id),
  deleted_at timestamptz,
  unique (workspace_id, key)
);

create table clients (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  country text,
  currency text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  created_by uuid references auth.users(id),
  deleted_at timestamptz
);

create table projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  client_id uuid not null references clients(id) on delete restrict,
  product_name text not null,
  country text not null,
  category text,
  website text,
  status project_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  created_by uuid references auth.users(id),
  deleted_at timestamptz
);

create table project_files (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  filename text not null,
  mime_type text,
  byte_size bigint,
  storage_path text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  created_by uuid references auth.users(id),
  deleted_at timestamptz
);

-- current state of each Brand Brain field (one row per field instance)
create table brand_brain_fields (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  section_key text not null,
  field_key text not null,
  item_key text not null default 'default',
  value jsonb,
  tag claim_tag not null default 'MISSING',
  source text,
  confidence confidence_level,
  missing_question text,
  author text not null default 'user',
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  deleted_at timestamptz,
  unique (project_id, section_key, field_key, item_key)
);

-- immutable history: every write is a new version; nothing is edited in place
create table brand_brain_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  version int not null,
  section_key text not null,
  field_key text not null,
  item_key text not null default 'default',
  value jsonb,
  tag claim_tag not null,
  source text,
  confidence confidence_level,
  diff jsonb not null,
  reason text,
  author text not null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (project_id, version)
);

create table brand_brain_conflicts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  field_a text not null,
  field_b text not null,
  description text not null,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  created_by uuid references auth.users(id),
  deleted_at timestamptz
);

create table approvals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  type approval_type not null,
  status approval_status not null default 'pending',
  payload jsonb not null default '{}'::jsonb,
  note text,
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  created_by uuid references auth.users(id),
  deleted_at timestamptz
);

create table audit_log (
  id bigserial primary key,
  workspace_id uuid,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  at timestamptz not null default now()
);

-- helpers
create or replace function is_workspace_member(p_workspace uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m where m.workspace_id = p_workspace and m.user_id = auth.uid() and m.deleted_at is null);
$$;

create or replace function is_workspace_editor(p_workspace uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m where m.workspace_id = p_workspace and m.user_id = auth.uid() and m.role in ('owner','editor') and m.deleted_at is null);
$$;

-- signup: create the user's workspace, membership and default settings
create or replace function handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare ws uuid;
begin
  insert into workspaces (name, owner_id, created_by) values (coalesce(split_part(new.email,'@',1),'مساحة عمل'), new.id, new.id) returning id into ws;
  insert into memberships (workspace_id, user_id, role, created_by) values (ws, new.id, 'owner', new.id);
  insert into settings (workspace_id, key, value, created_by) values
    (ws,'qa.pass_threshold','{"value":8}'::jsonb,new.id),
    (ws,'qa.max_rounds','{"value":2}'::jsonb,new.id),
    (ws,'qa.dimensions','{"value":["research","strategy","brand","messaging","offer","creative","copy","journey","evidence","consistency"]}'::jsonb,new.id),
    (ws,'brand_brain.completeness_target','{"value":70}'::jsonb,new.id);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- write path: append-only version + current-state update, with tag-promotion gate
create or replace function bb_write(
  p_project uuid, p_section text, p_field text, p_item text,
  p_value jsonb, p_tag claim_tag, p_source text, p_confidence confidence_level,
  p_reason text, p_author text
) returns brand_brain_fields
language plpgsql security definer set search_path = public as $$
declare
  v_ws uuid; v_prev brand_brain_fields; v_version int; v_diff jsonb; v_row brand_brain_fields;
begin
  select workspace_id into v_ws from projects where id = p_project and deleted_at is null;
  if v_ws is null then raise exception 'project_not_found'; end if;
  if not is_workspace_editor(v_ws) then raise exception 'not_authorized'; end if;

  select * into v_prev from brand_brain_fields
    where project_id = p_project and section_key = p_section and field_key = p_field and item_key = p_item;

  if v_prev.id is not null and v_prev.tag in ('INFERENCE','ASSUMPTION') and p_tag = 'FACT' then
    if not exists (select 1 from approvals a where a.project_id = p_project and a.type = 'tag_promotion'
      and a.status = 'approved' and a.payload->>'field' = p_section || '.' || p_field || '.' || p_item) then
      raise exception 'tag_promotion_requires_approval';
    end if;
  end if;

  select coalesce(max(version),0) + 1 into v_version from brand_brain_versions where project_id = p_project;
  v_diff := jsonb_build_object(
    'before', case when v_prev.id is null then null else jsonb_build_object('value',v_prev.value,'tag',v_prev.tag,'source',v_prev.source,'confidence',v_prev.confidence) end,
    'after', jsonb_build_object('value',p_value,'tag',p_tag,'source',p_source,'confidence',p_confidence)
  );

  insert into brand_brain_versions (workspace_id, project_id, version, section_key, field_key, item_key, value, tag, source, confidence, diff, reason, author, created_by)
  values (v_ws, p_project, v_version, p_section, p_field, p_item, p_value, p_tag, p_source, p_confidence, v_diff, p_reason, p_author, auth.uid());

  insert into brand_brain_fields (workspace_id, project_id, section_key, field_key, item_key, value, tag, source, confidence, author, version, created_by)
  values (v_ws, p_project, p_section, p_field, p_item, p_value, p_tag, p_source, p_confidence, p_author, v_version, auth.uid())
  on conflict (project_id, section_key, field_key, item_key) do update
    set value = excluded.value, tag = excluded.tag, source = excluded.source, confidence = excluded.confidence,
        author = excluded.author, version = excluded.version, updated_at = now()
  returning * into v_row;

  insert into audit_log (workspace_id, actor_id, action, entity, entity_id, before, after)
  values (v_ws, auth.uid(), 'brand_brain.write', 'brand_brain_fields', v_row.id::text,
          case when v_prev.id is null then null else to_jsonb(v_prev) end, to_jsonb(v_row));
  return v_row;
end $$;

-- immutability guards
create or replace function forbid_history_mutation() returns trigger language plpgsql as $$
begin raise exception 'brand_brain_versions is append-only'; end $$;
create trigger bbv_no_update before update or delete on brand_brain_versions for each row execute function forbid_history_mutation();

create or replace function forbid_audit_mutation() returns trigger language plpgsql as $$
begin raise exception 'audit_log is append-only'; end $$;
create trigger audit_no_update before update or delete on audit_log for each row execute function forbid_audit_mutation();

-- RLS
alter table workspaces enable row level security;
alter table memberships enable row level security;
alter table settings enable row level security;
alter table clients enable row level security;
alter table projects enable row level security;
alter table project_files enable row level security;
alter table brand_brain_fields enable row level security;
alter table brand_brain_versions enable row level security;
alter table brand_brain_conflicts enable row level security;
alter table approvals enable row level security;
alter table audit_log enable row level security;

create policy ws_select on workspaces for select using (is_workspace_member(id));
create policy ws_update on workspaces for update using (is_workspace_editor(id));
create policy mem_select on memberships for select using (is_workspace_member(workspace_id));
create policy set_all on settings for all using (is_workspace_member(workspace_id)) with check (is_workspace_editor(workspace_id));
create policy cl_all on clients for all using (is_workspace_member(workspace_id)) with check (is_workspace_editor(workspace_id));
create policy pr_all on projects for all using (is_workspace_member(workspace_id)) with check (is_workspace_editor(workspace_id));
create policy pf_all on project_files for all using (is_workspace_member(workspace_id)) with check (is_workspace_editor(workspace_id));
create policy bbf_select on brand_brain_fields for select using (is_workspace_member(workspace_id));
create policy bbv_select on brand_brain_versions for select using (is_workspace_member(workspace_id));
create policy bbc_all on brand_brain_conflicts for all using (is_workspace_member(workspace_id)) with check (is_workspace_editor(workspace_id));
create policy ap_select on approvals for select using (is_workspace_member(workspace_id));
create policy ap_write on approvals for insert with check (is_workspace_editor(workspace_id));
create policy ap_decide on approvals for update using (is_workspace_editor(workspace_id));
create policy audit_select on audit_log for select using (is_workspace_member(workspace_id));
