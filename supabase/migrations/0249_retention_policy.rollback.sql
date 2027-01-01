-- 0249 rollback: رجوع سياسة الاحتفاظ القديمة وإلغاء الجدولة

begin;

select cron.unschedule('cleanup-retention');

create or replace function public.cleanup_retention(p_dry_run boolean default true)
returns table(step_name text, rows_affected bigint)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_n bigint;
begin
  if p_dry_run then
    select count(*) into v_n from public.notifications where created_at < now() - interval '90 days';
  else
    delete from public.notifications where created_at < now() - interval '90 days';
    get diagnostics v_n = row_count;
  end if;
  step_name := 'notifications_90d'; rows_affected := v_n; return next;

  if p_dry_run then
    select count(*) into v_n from public.stage_calls where created_at < now() - interval '90 days';
  else
    delete from public.stage_calls where created_at < now() - interval '90 days';
    get diagnostics v_n = row_count;
  end if;
  step_name := 'stage_calls_90d'; rows_affected := v_n; return next;

  if p_dry_run then
    select count(*) into v_n from (
      select id, row_number() over (partition by project_id order by created_at desc) rn
      from public.stage_outputs
    ) x where rn > 50;
  else
    delete from public.stage_outputs s
     using (
       select id from (
         select id, row_number() over (partition by project_id order by created_at desc) rn
         from public.stage_outputs
       ) x where rn > 50
     ) d
     where s.id = d.id;
    get diagnostics v_n = row_count;
  end if;
  step_name := 'stage_outputs_keep50_per_project'; rows_affected := v_n; return next;

  if p_dry_run then
    select count(*) into v_n from (
      select id, row_number() over (partition by page_id order by written_at desc) rn
      from public.landing_page_versions
    ) x where rn > 50;
  else
    delete from public.landing_page_versions v
     using (
       select id from (
         select id, row_number() over (partition by page_id order by written_at desc) rn
         from public.landing_page_versions
       ) x where rn > 50
     ) d
     where v.id = d.id;
    get diagnostics v_n = row_count;
  end if;
  step_name := 'landing_page_versions_keep50_per_page'; rows_affected := v_n; return next;

  if p_dry_run then
    select count(*) into v_n from public.store_carts
     where last_seen_at < now() - interval '7 days' and recovered_order_id is null;
  else
    delete from public.store_carts
     where last_seen_at < now() - interval '7 days' and recovered_order_id is null;
    get diagnostics v_n = row_count;
  end if;
  step_name := 'store_carts_7d_unconverted'; rows_affected := v_n; return next;
end
$function$;

commit;
