-- 0190 — the invited member could not see the organization.
--
-- `is_org_member` and `has_permission` read `org_members`, and ten policies across five tables
-- (`organizations`, `organization_settings`, `organization_flags`, `organization_api_keys`, `org_members`)
-- are built on those two functions. `org_members` was written in exactly one place: the signup trigger. An
-- invitation writes `memberships` and nothing else, so an invited editor could not read the organization's
-- settings, could not see its flags, could not be given an API key, and could not add anyone.
--
-- Two holes made it worse, and both are closed here:
--   * `role_permissions` had no `editor`, so copying `memberships.role = 'editor'` into `org_members` would
--     have given the editor zero permissions — a row that joins to nothing.
--   * `is_platform_admin()` looks for `platform_admin` and `super_admin` in `role_permissions`; neither key
--     existed there, so the function could never answer true. The rows are added for the function only: no
--     screen and no route hands either role out.
--
-- The decision on what an editor may do (recorded, not invented): read the organization, its settings and its
-- flags; write none of them; read and write nothing on `organization_api_keys`; read `org_members` and not
-- change it. Content work, no administration.
begin;

-- ---------- the roles the function needs ----------
insert into public.roles (key, label) values
  ('editor', 'Editor')
on conflict (key) do nothing;

-- An editor: read only, and only the three things the decision names. `read` is the permission key the ten
-- policies test through `has_permission`; `write`, `approve`, `publish`, `delete`, `billing.manage`,
-- `ai.manage`, `brand_brain.write`, `users.manage` and `org.manage` are deliberately absent.
insert into public.role_permissions (role_key, permission_key)
select 'editor', 'read'
where not exists (select 1 from public.role_permissions where role_key = 'editor' and permission_key = 'read');

-- The two admin keys exist so `is_platform_admin()` can answer. They are granted here and only here: there is
-- no route, no screen and no policy in the app that writes either of them.
insert into public.role_permissions (role_key, permission_key)
select r.key, 'read'
  from public.roles r
 where r.key in ('platform_admin', 'super_admin')
   and not exists (select 1 from public.role_permissions rp where rp.role_key = r.key and rp.permission_key = 'read');

-- ---------- one row per membership, kept in step ----------
/**
 * Mirrors one `memberships` row into `org_members`.
 *
 * The role is copied as-is when `role_permissions` knows it. A role the permission table has never heard of is
 * left out rather than guessed: a row joining to nothing reads as «has no permissions», which is exactly the
 * silent state this migration exists to end.
 */
create or replace function public.sync_org_member()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_org uuid;
  v_role text := new.role;
begin
  select w.organization_id into v_org from public.workspaces w where w.id = new.workspace_id;
  if v_org is null then
    return new; -- a workspace with no organization has nothing to mirror into
  end if;
  if v_role is not null and not exists (select 1 from public.role_permissions rp where rp.role_key = v_role) then
    -- Unknown role: do not invent permissions for it, and leave a row that says so rather than one that lies.
    v_role := null;
  end if;

  insert into public.org_members (organization_id, user_id, role_key, created_by, updated_at)
  values (v_org, new.user_id, coalesce(v_role, 'viewer'), new.user_id, now())
  on conflict (organization_id, user_id) do update
     set role_key = coalesce(v_role, public.org_members.role_key),
         updated_at = now(),
         deleted_at = case when new.deleted_at is null then null else now() end
   where public.org_members.role_key is distinct from coalesce(v_role, public.org_members.role_key)
      or public.org_members.deleted_at is distinct from (case when new.deleted_at is null then null else now() end);

  return new;
end;
$fn$;

comment on function public.sync_org_member() is
  'بيزامن عضوية المساحة مع org_members: الدور زي ما هو لو role_permissions عارفاه، وغير كده صف بلا صلاحيات (viewer) بدل اختراع.';

drop trigger if exists memberships_sync_org_member on public.memberships;
create trigger memberships_sync_org_member
  after insert or update of role, deleted_at on public.memberships
  for each row execute function public.sync_org_member();

-- ---------- what the existing rows need ----------
-- Every membership that already exists gets its mirror. Without this the trigger only fixes the future and
-- every invited member who is already in the product stays invisible.
insert into public.org_members (organization_id, user_id, role_key, created_by, updated_at)
select w.organization_id,
       m.user_id,
       case when exists (select 1 from public.role_permissions rp where rp.role_key = m.role) then m.role else 'viewer' end,
       m.user_id,
       now()
  from public.memberships m
  join public.workspaces w on w.id = m.workspace_id
 where m.deleted_at is null
   and w.organization_id is not null
on conflict (organization_id, user_id) do nothing;

-- An organization with no settings row answered every settings read with nothing. One row each, so a new
-- organization never starts in that state again.
insert into public.organization_settings (organization_id)
select o.id from public.organizations o
 where not exists (select 1 from public.organization_settings s where s.organization_id = o.id);

create or replace function public.default_org_settings()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
begin
  insert into public.organization_settings (organization_id) values (new.id)
  on conflict (organization_id) do nothing;
  return new;
end;
$fn$;

drop trigger if exists organizations_default_settings on public.organizations;
create trigger organizations_default_settings
  after insert on public.organizations
  for each row execute function public.default_org_settings();

notify pgrst, 'reload schema';

commit;
