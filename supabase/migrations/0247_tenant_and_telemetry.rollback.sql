-- 0247 rollback

begin;

create or replace function public.set_tenant_columns()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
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
  new.created_by := coalesce(auth.uid(), new.created_by);
  return new;
end $function$;

drop policy if exists "runs_editor_all" on public.runs;
create policy "runs_all" on public.runs for all to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));

drop policy if exists "rs_editor_all" on public.run_stages;
create policy "rs_all" on public.run_stages for all to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));

drop policy if exists "prompt_runs_editor_select" on public.prompt_runs;
create policy "prompt_runs_select" on public.prompt_runs for select to authenticated
using (public.is_workspace_member(workspace_id));

drop policy if exists "sc_editor_read" on public.stage_calls;
create policy "sc_read" on public.stage_calls for select to authenticated
using (public.is_workspace_member(workspace_id));

commit;
