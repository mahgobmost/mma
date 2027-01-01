-- 0259: cleanup_retention — السلات الميتة 30 يوم بدل 7
-- قرار صاحب المنتج: أسبوع قصير على متجر COD ومفيش ميزة استرجاع سلات، فالنافذة تبقى 30 يوم.
-- باقي الخطوات زي ما هي بالحرف: notifications 90d · stage_calls 90d ·
-- stage_outputs آخر 200 لكل مشروع وأقدم من 30 يوم · landing_page_versions آخر 50 لكل صفحة وأقدم من 30 يوم.
-- audit_log مستثنى بالتصميم.

begin;

create or replace function public.cleanup_retention(p_dry_run boolean default true)
returns table(step_name text, rows_affected bigint)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_n bigint;
begin
  -- 1) إشعارات أقدم من ٩٠ يوم
  if p_dry_run then
    select count(*) into v_n from public.notifications where created_at < now() - interval '90 days';
  else
    delete from public.notifications where created_at < now() - interval '90 days';
    get diagnostics v_n = row_count;
  end if;
  step_name := 'notifications_90d'; rows_affected := v_n; return next;

  -- 2) نداءات الرن أقدم من ٩٠ يوم
  if p_dry_run then
    select count(*) into v_n from public.stage_calls where created_at < now() - interval '90 days';
  else
    delete from public.stage_calls where created_at < now() - interval '90 days';
    get diagnostics v_n = row_count;
  end if;
  step_name := 'stage_calls_90d'; rows_affected := v_n; return next;

  -- 3) مخرجات المراحل: آخر ٢٠٠ لكل مشروع، وأقدم من ٣٠ يوم بس
  if p_dry_run then
    select count(*) into v_n from (
      select id, created_at, row_number() over (partition by project_id order by created_at desc) rn
      from public.stage_outputs
    ) x where rn > 200 and created_at < now() - interval '30 days';
  else
    delete from public.stage_outputs s
     using (
       select id from (
         select id, created_at, row_number() over (partition by project_id order by created_at desc) rn
         from public.stage_outputs
       ) x where rn > 200 and created_at < now() - interval '30 days'
     ) d
     where s.id = d.id;
    get diagnostics v_n = row_count;
  end if;
  step_name := 'stage_outputs_keep200_30d'; rows_affected := v_n; return next;

  -- 4) نسخ الصفحات: آخر ٥٠ لكل صفحة، وأقدم من ٣٠ يوم بس
  if p_dry_run then
    select count(*) into v_n from (
      select id, written_at, row_number() over (partition by page_id order by written_at desc) rn
      from public.landing_page_versions
    ) x where rn > 50 and written_at < now() - interval '30 days';
  else
    delete from public.landing_page_versions v
     using (
       select id from (
         select id, written_at, row_number() over (partition by page_id order by written_at desc) rn
         from public.landing_page_versions
       ) x where rn > 50 and written_at < now() - interval '30 days'
     ) d
     where v.id = d.id;
    get diagnostics v_n = row_count;
  end if;
  step_name := 'landing_page_versions_keep50_30d'; rows_affected := v_n; return next;

  -- 5) سلات ميتة: أقدم من ٣٠ يوم وما اتحولتش لأوردر (0259: كانت ٧ أيام)
  if p_dry_run then
    select count(*) into v_n from public.store_carts
     where last_seen_at < now() - interval '30 days' and recovered_order_id is null;
  else
    delete from public.store_carts
     where last_seen_at < now() - interval '30 days' and recovered_order_id is null;
    get diagnostics v_n = row_count;
  end if;
  step_name := 'store_carts_30d_unconverted'; rows_affected := v_n; return next;

  -- audit_log مستثنى بالتصميم: سجل أمني مايتمسحش.
end
$function$;

revoke all on function public.cleanup_retention(boolean) from public, anon, authenticated;

grant execute on function public.cleanup_retention(boolean) to service_role;

commit;
