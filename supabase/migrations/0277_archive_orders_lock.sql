-- 0277: archive_orders تقفل الصفوف قبل التحديث
-- العيب: أرشفة أوردر في نفس لحظة تعديله = آخر كتابة تكسب، وممكن أوردر يتأرشف وهو بيتعدّل.
-- الحل: for update على نفس الصفوف اللي هتتأرشف، بنفس شرط الصلاحية، قبل الـupdate.

begin;

create or replace function public.archive_orders(p_ids uuid[])
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare n integer;
begin
  if p_ids is null or array_length(p_ids, 1) is null then
    return 0;
  end if;

  -- قفل الصفوف المستهدفة الأول (نفس الشرط بالحرف) عشان مفيش تعديل يتزحلق في النص
  perform 1
     from public.landing_orders o
    where o.id = any(p_ids)
      and o.archived_at is null
      and public.is_workspace_editor(o.workspace_id)
      for update;

  update public.landing_orders o
     set archived_at = now()
   where o.id = any(p_ids)
     and o.archived_at is null
     and public.is_workspace_editor(o.workspace_id);
  get diagnostics n = row_count;
  return n;
end
$function$;

revoke all on function public.archive_orders(uuid[]) from public, anon;
grant execute on function public.archive_orders(uuid[]) to authenticated;

commit;
