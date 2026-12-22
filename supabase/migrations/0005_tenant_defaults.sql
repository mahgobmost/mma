-- 0005_tenant_defaults — fill tenant columns from the caller's membership so no
-- client can create a row in the wrong workspace (or with no workspace at all).
create or replace function set_tenant_columns()
returns trigger language plpgsql security definer set search_path = public as $$
declare m record;
begin
  if new.workspace_id is null then
    select m2.workspace_id, m2.organization_id into m
    from memberships m2
    where m2.user_id = auth.uid() and m2.deleted_at is null
    order by m2.created_at
    limit 1;
    if m.workspace_id is null then raise exception 'no_workspace_for_user'; end if;
    new.workspace_id := m.workspace_id;
    new.organization_id := m.organization_id;
  elsif new.organization_id is null then
    select w.organization_id into new.organization_id from workspaces w where w.id = new.workspace_id;
  end if;
  new.created_by := coalesce(new.created_by, auth.uid());
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['clients','projects','project_files','brand_brain_fields','brand_brain_conflicts','approvals'] loop
    execute format('drop trigger if exists set_tenant_%1$s on %1$s', t);
    execute format('create trigger set_tenant_%1$s before insert on %1$s for each row execute function set_tenant_columns()', t);
  end loop;
end $$;
