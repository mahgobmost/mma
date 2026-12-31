-- 0177_set_tenant_columns_created_by_rollback.sql
-- النسخة الأصلية بالحرف من pg_get_functiondef قبل التعديل. مفيش begin/commit هنا.
CREATE OR REPLACE FUNCTION public.set_tenant_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$
;
