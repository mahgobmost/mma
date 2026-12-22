-- 0002_enterprise — organizations layer, RBAC, feature flags, brand brain section registry
create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  plan text not null default 'free',
  spend_cap_usd numeric(10,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  created_by uuid references auth.users(id),
  deleted_at timestamptz
);

create table org_members (
  organization_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role_key text not null default 'organization_owner',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  created_by uuid references auth.users(id),
  deleted_at timestamptz,
  primary key (organization_id, user_id)
);

create table roles (
  key text primary key,
  label text not null,
  is_system boolean not null default true,
  created_at timestamptz not null default now()
);

create table permissions (
  key text primary key,
  label text not null,
  created_at timestamptz not null default now()
);

create table role_permissions (
  role_key text not null references roles(key) on delete cascade,
  permission_key text not null references permissions(key) on delete cascade,
  primary key (role_key, permission_key)
);

create table feature_flags (
  key text primary key,
  default_enabled boolean not null default false,
  description text,
  created_at timestamptz not null default now()
);

create table organization_flags (
  organization_id uuid not null references organizations(id) on delete cascade,
  flag_key text not null references feature_flags(key) on delete cascade,
  enabled boolean not null,
  updated_at timestamptz not null default now(),
  primary key (organization_id, flag_key)
);

-- Brand Brain section/field registry (seeded data, not code)
create table brand_brain_sections (
  key text primary key,
  label text not null,
  order_no int not null,
  created_at timestamptz not null default now()
);

create table brand_brain_field_defs (
  id uuid primary key default gen_random_uuid(),
  section_key text not null references brand_brain_sections(key) on delete cascade,
  field_key text not null,
  label text not null,
  field_type text not null default 'text',
  missing_question text not null,
  columns jsonb,
  order_no int not null default 0,
  created_at timestamptz not null default now(),
  unique (section_key, field_key)
);

-- add organization_id everywhere and backfill from the workspace owner
alter table workspaces add column organization_id uuid references organizations(id) on delete cascade;
alter table memberships add column organization_id uuid references organizations(id) on delete cascade;
alter table settings add column organization_id uuid references organizations(id) on delete cascade;
alter table clients add column organization_id uuid references organizations(id) on delete cascade;
alter table projects add column organization_id uuid references organizations(id) on delete cascade;
alter table project_files add column organization_id uuid references organizations(id) on delete cascade;
alter table brand_brain_fields add column organization_id uuid references organizations(id) on delete cascade;
alter table brand_brain_versions add column organization_id uuid references organizations(id) on delete cascade;
alter table brand_brain_conflicts add column organization_id uuid references organizations(id) on delete cascade;
alter table approvals add column organization_id uuid references organizations(id) on delete cascade;
alter table audit_log add column organization_id uuid;

-- backfill: one organization per existing workspace owner (set-based, no plpgsql)
insert into organizations (name, owner_id, created_by)
select distinct on (w.owner_id) w.name, w.owner_id, w.owner_id
from workspaces w
where w.organization_id is null
order by w.owner_id, w.created_at
on conflict do nothing;

insert into org_members (organization_id, user_id, role_key, created_by)
select o.id, o.owner_id, 'organization_owner', o.owner_id
from organizations o
where o.deleted_at is null
on conflict do nothing;

update workspaces w set organization_id = o.id
from organizations o where o.owner_id = w.owner_id and w.organization_id is null;

update memberships m set organization_id = w.organization_id
from workspaces w where w.id = m.workspace_id and m.organization_id is null;
update settings s set organization_id = w.organization_id
from workspaces w where w.id = s.workspace_id and s.organization_id is null;
update clients c set organization_id = w.organization_id
from workspaces w where w.id = c.workspace_id and c.organization_id is null;
update projects p set organization_id = w.organization_id
from workspaces w where w.id = p.workspace_id and p.organization_id is null;
update project_files f set organization_id = w.organization_id
from workspaces w where w.id = f.workspace_id and f.organization_id is null;
update brand_brain_fields b set organization_id = w.organization_id
from workspaces w where w.id = b.workspace_id and b.organization_id is null;
update brand_brain_versions v set organization_id = w.organization_id
from workspaces w where w.id = v.workspace_id and v.organization_id is null;
update brand_brain_conflicts x set organization_id = w.organization_id
from workspaces w where w.id = x.workspace_id and x.organization_id is null;
update approvals a set organization_id = w.organization_id
from workspaces w where w.id = a.workspace_id and a.organization_id is null;

alter table workspaces alter column organization_id set not null;
alter table memberships alter column organization_id set not null;
alter table settings alter column organization_id set not null;
alter table clients alter column organization_id set not null;
alter table projects alter column organization_id set not null;
alter table project_files alter column organization_id set not null;
alter table brand_brain_fields alter column organization_id set not null;
alter table brand_brain_versions alter column organization_id set not null;
alter table brand_brain_conflicts alter column organization_id set not null;
alter table approvals alter column organization_id set not null;

create index on workspaces (organization_id);
create index on clients (organization_id);
create index on projects (organization_id);
create index on brand_brain_fields (organization_id, project_id);
create index on brand_brain_versions (organization_id, project_id);
create index on audit_log (organization_id, at);

-- RBAC helpers
create or replace function is_org_member(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from org_members m where m.organization_id = p_org and m.user_id = auth.uid() and m.deleted_at is null);
$$;

create or replace function has_permission(p_org uuid, p_permission text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from org_members m
    join role_permissions rp on rp.role_key = m.role_key
    where m.organization_id = p_org and m.user_id = auth.uid() and m.deleted_at is null
      and rp.permission_key = p_permission
  );
$$;

-- signup: organization + workspace + owner membership + default settings
create or replace function handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare org uuid; ws uuid;
begin
  insert into organizations (name, owner_id, created_by) values (coalesce(split_part(new.email,'@',1),'مؤسسة'), new.id, new.id) returning id into org;
  insert into org_members (organization_id, user_id, role_key, created_by) values (org, new.id, 'organization_owner', new.id);
  insert into workspaces (name, owner_id, organization_id, created_by) values (coalesce(split_part(new.email,'@',1),'مساحة عمل'), new.id, org, new.id) returning id into ws;
  insert into memberships (workspace_id, user_id, role, organization_id, created_by) values (ws, new.id, 'owner', org, new.id);
  insert into settings (workspace_id, organization_id, key, value, created_by) values
    (ws, org, 'qa.pass_threshold', '{"value":85}'::jsonb, new.id),
    (ws, org, 'qa.max_rounds', '{"value":2}'::jsonb, new.id),
    (ws, org, 'qa.dimensions', '{"value":["research_accuracy","evidence","logic","brand_fit","audience_fit","business_impact","originality","consistency","conversion_likelihood","compliance"]}'::jsonb, new.id),
    (ws, org, 'decision.min_confidence', '{"value":70}'::jsonb, new.id),
    (ws, org, 'brand_brain.completeness_target', '{"value":70}'::jsonb, new.id),
    (ws, org, 'product.name', '{"value":"Mahgoub Marketing Agents"}'::jsonb, new.id);
  return new;
end $$;

-- write path now carries organization_id and permission checks
create or replace function bb_write(
  p_project uuid, p_section text, p_field text, p_item text,
  p_value jsonb, p_tag claim_tag, p_source text, p_confidence confidence_level,
  p_reason text, p_author text
) returns brand_brain_fields
language plpgsql security definer set search_path = public as $$
declare
  v_ws uuid; v_org uuid; v_prev brand_brain_fields; v_version int; v_diff jsonb; v_row brand_brain_fields;
begin
  select workspace_id, organization_id into v_ws, v_org from projects where id = p_project and deleted_at is null;
  if v_ws is null then raise exception 'project_not_found'; end if;
  if not is_workspace_editor(v_ws) then raise exception 'not_authorized'; end if;
  if not has_permission(v_org, 'brand_brain.write') then raise exception 'missing_permission:brand_brain.write'; end if;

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

  insert into brand_brain_versions (workspace_id, organization_id, project_id, version, section_key, field_key, item_key, value, tag, source, confidence, diff, reason, author, created_by)
  values (v_ws, v_org, p_project, v_version, p_section, p_field, p_item, p_value, p_tag, p_source, p_confidence, v_diff, p_reason, p_author, auth.uid());

  insert into brand_brain_fields (workspace_id, organization_id, project_id, section_key, field_key, item_key, value, tag, source, confidence, author, version, created_by)
  values (v_ws, v_org, p_project, p_section, p_field, p_item, p_value, p_tag, p_source, p_confidence, p_author, v_version, auth.uid())
  on conflict (project_id, section_key, field_key, item_key) do update
    set value = excluded.value, tag = excluded.tag, source = excluded.source, confidence = excluded.confidence,
        author = excluded.author, version = excluded.version, updated_at = now()
  returning * into v_row;

  insert into audit_log (workspace_id, organization_id, actor_id, action, entity, entity_id, before, after)
  values (v_ws, v_org, auth.uid(), 'brand_brain.write', 'brand_brain_fields', v_row.id::text,
          case when v_prev.id is null then null else to_jsonb(v_prev) end, to_jsonb(v_row));
  return v_row;
end $$;

-- RLS for new tables
alter table organizations enable row level security;
alter table org_members enable row level security;
alter table roles enable row level security;
alter table permissions enable row level security;
alter table role_permissions enable row level security;
alter table feature_flags enable row level security;
alter table organization_flags enable row level security;
alter table brand_brain_sections enable row level security;
alter table brand_brain_field_defs enable row level security;

create policy org_select on organizations for select using (is_org_member(id));
create policy org_update on organizations for update using (has_permission(id,'org.manage'));
create policy org_members_select on org_members for select using (is_org_member(organization_id));
create policy org_members_write on org_members for insert with check (has_permission(organization_id,'users.manage'));
create policy roles_read on roles for select using (true);
create policy perms_read on permissions for select using (true);
create policy role_perms_read on role_permissions for select using (true);
create policy flags_read on feature_flags for select using (true);
create policy org_flags_read on organization_flags for select using (is_org_member(organization_id));
create policy org_flags_write on organization_flags for all using (has_permission(organization_id,'org.manage')) with check (has_permission(organization_id,'org.manage'));
create policy bb_sections_read on brand_brain_sections for select using (true);
create policy bb_defs_read on brand_brain_field_defs for select using (true);

-- seed roles and permissions
insert into roles (key,label) values
  ('super_admin','Super Admin'),('platform_admin','Platform Admin'),('organization_owner','Organization Owner'),
  ('marketing_director','Marketing Director'),('strategist','Strategist'),('media_buyer','Media Buyer'),
  ('copywriter','Copywriter'),('designer','Designer'),('sales','Sales'),('viewer','Viewer');

insert into permissions (key,label) values
  ('read','قراءة'),('write','كتابة'),('approve','اعتماد'),('publish','نشر'),('delete','حذف'),
  ('billing.manage','إدارة الفواتير'),('ai.manage','إدارة الذكاء الاصطناعي'),
  ('brand_brain.write','إدارة البراند برين'),('users.manage','إدارة المستخدمين'),('org.manage','إدارة المؤسسة');

insert into role_permissions (role_key,permission_key)
select 'organization_owner', key from permissions
union all select 'super_admin', key from permissions
union all select 'platform_admin', key from permissions
union all select 'marketing_director', unnest(array['read','write','approve','brand_brain.write','ai.manage'])
union all select 'strategist', unnest(array['read','write','brand_brain.write'])
union all select 'media_buyer', unnest(array['read','write'])
union all select 'copywriter', unnest(array['read','write'])
union all select 'designer', unnest(array['read','write'])
union all select 'sales', unnest(array['read'])
union all select 'viewer', unnest(array['read']);

insert into feature_flags (key, default_enabled, description) values
  ('agent_runs', false, 'تشغيل الوكلاء'),
  ('asset_studio', false, 'استوديو الأصول'),
  ('workflow_builder', false, 'باني سير العمل'),
  ('benchmarking', false, 'مقارنة الإصدارات');
