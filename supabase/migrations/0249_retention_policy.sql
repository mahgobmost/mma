-- 0249: سياسة الاحتفاظ الجديدة + جدولة التنضيف
-- الحدود الجديدة (قرار صاحب المنتج):
--   stage_outputs:        أقدم من 30 يوم  و  فوق آخر 200 لكل مشروع
--   landing_page_versions: أقدم من 30 يوم  و  فوق آخر 50 لكل صفحة
--   stage_calls: 90 يوم · notifications: 90 يوم · store_carts: 7 أيام بلا أوردر (زي ما هي)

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

  -- 3) مخرجات المراحل: آخر ٢٠٠ لكل مشروع، وأقدم من ٣٠ يوم بس (0249)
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

  -- 4) نسخ الصفحات: آخر ٥٠ لكل صفحة، وأقدم من ٣٠ يوم بس (0249)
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

  -- 5) سلات ميتة: أقدم من ٧ أيام وما اتحولتش لأوردر
  if p_dry_run then
    select count(*) into v_n from public.store_carts
     where last_seen_at < now() - interval '7 days' and recovered_order_id is null;
  else
    delete from public.store_carts
     where last_seen_at < now() - interval '7 days' and recovered_order_id is null;
    get diagnostics v_n = row_count;
  end if;
  step_name := 'store_carts_7d_unconverted'; rows_affected := v_n; return next;

  -- audit_log مستثنى بالتصميم: سجل أمني مايتمسحش.
end
$function$;

-- الجدولة: كل يوم ٠٣:١٥ UTC (٠٥:١٥ القاهرة)
select cron.schedule(
  'cleanup-retention',
  '15 3 * * *',
  $$select * from public.cleanup_retention(false)$$
);

commit;
