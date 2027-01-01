-- 0247: الجذر بالتفرعات — الحارس اللي ناقص
-- ١) set_tenant_columns: كانت بتختار أقدم عضوية بـ limit 1 بدون ترتيب معنى
--    (أي حد عضو في أكتر من مساحة كان أي صف جديد بيتحط في مساحة عشوائية بصمت)
--    دلوقتي: عضوية واحدة → استخدمها. أكتر من واحدة → رفض واضح بدل التخمين.
-- ٢) جداول التليمتري بتاعة التشغيل (runs · run_stages · prompt_runs · stage_calls):
--    فيها cost_usd وtokens — كانت مقروءة لأي عضو (viewer كمان). بقت للمحرر+.

begin;

create or replace function public.set_tenant_columns()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare m record; v_count int;
begin
  if new.workspace_id is null then
    select count(*) into v_count
    from memberships m2
    where m2.user_id = auth.uid() and m2.deleted_at is null;

    if v_count = 0 then
      raise exception 'no_workspace_for_user';
    end if;

    if v_count > 1 then
      raise exception 'ambiguous_workspace: member of % workspaces — workspace_id must be sent explicitly', v_count;
    end if;

    select m2.workspace_id, m2.organization_id into m
    from memberships m2
    where m2.user_id = auth.uid() and m2.deleted_at is null;

    new.workspace_id := m.workspace_id;
    new.organization_id := m.organization_id;

  elsif new.organization_id is null then
    select w.organization_id into new.organization_id from workspaces w where w.id = new.workspace_id;
  end if;

  new.created_by := coalesce(auth.uid(), new.created_by);
  return new;
end
$function$;

-- runs
drop policy if exists "runs_all" on public.runs;
create policy "runs_editor_all" on public.runs
for all to authenticated
using (public.is_workspace_editor(workspace_id))
with check (public.is_workspace_editor(workspace_id));

-- run_stages
drop policy if exists "rs_all" on public.run_stages;
create policy "rs_editor_all" on public.run_stages
for all to authenticated
using (public.is_workspace_editor(workspace_id))
with check (public.is_workspace_editor(workspace_id));

-- prompt_runs
drop policy if exists "prompt_runs_select" on public.prompt_runs;
create policy "prompt_runs_editor_select" on public.prompt_runs
for select to authenticated
using (public.is_workspace_editor(workspace_id));

-- stage_calls
drop policy if exists "sc_read" on public.stage_calls;
create policy "sc_editor_read" on public.stage_calls
for select to authenticated
using (public.is_workspace_editor(workspace_id));

commit;
