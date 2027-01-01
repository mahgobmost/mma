-- 0248 rollback

begin;

create or replace function public.record_landing_page_version()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if tg_op = 'INSERT' then
    insert into landing_page_versions (page_id, workspace_id, body, headline, written_by, source)
    values (new.id, new.workspace_id, coalesce(new.body, '{}'::jsonb), new.headline, auth.uid(), 'insert');
    return new;
  end if;
  insert into landing_page_versions (page_id, workspace_id, body, headline, written_by, source)
  values (old.id, old.workspace_id, coalesce(old.body, '{}'::jsonb), old.headline, auth.uid(), 'update');
  return new;
end
$function$;

grant execute on function public.guard_brand_brain_field_key() to public, anon, authenticated;
grant execute on function public.guard_order_money_columns() to public, anon, authenticated;
grant execute on function public.guard_proposal_field() to public, anon, authenticated;
grant execute on function public.landing_orders_set_no() to public, anon, authenticated;

drop index if exists public.run_stages_run_status_idx;
drop index if exists public.approvals_ws_status_idx;
drop index if exists public.projects_ws_status_idx;

select cron.unschedule('stall-stale-runs');
select cron.unschedule('fail-abandoned-runs');

commit;
