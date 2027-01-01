-- 0248: الجذر بالتفرعات — البلوات + الحارس التشغيلي
-- ١) record_landing_page_version: كانت بتكتب نسخة جديدة من الصفحة على أي UPDATE
--    حتى لو المحتوى ما اتغيرش. 63 نسخة من 359 مكررة بلا تغيير (4.4 MB).
-- ٢) 4 دوال trigger كانت لسه قابلة للنداء من anon/authenticated — الباقي اتسحب في 0239.
-- ٣) مفيش scheduler في القاعدة: pg_cron مش مفعّل، فـ cleanup_retention ومهام الرن المعلّق
--    عمرها ما اشتغلت. بنفعّل pg_cron ونظبّط مهام الرن (من غير تنضيف — ده مستني موافقة).
-- ٤) فهارس على أعمدة القرار اللي بتتسأل كتير: حالة المراحل، وحالة الموافقات/المشاريع.

begin;

-- ١) نسخة الصفحة تتكتب بس لما المحتوى يتغير فعلًا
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

  -- 0248: مفيش تغيير في المحتوى → مفيش نسخة
  if new.body is not distinct from old.body and new.headline is not distinct from old.headline then
    return new;
  end if;

  insert into landing_page_versions (page_id, workspace_id, body, headline, written_by, source)
  values (old.id, old.workspace_id, coalesce(old.body, '{}'::jsonb), old.headline, auth.uid(), 'update');
  return new;
end
$function$;

-- ٢) سحب النداء المباشر من الدوال اللي هي trigger functions
revoke all on function public.guard_brand_brain_field_key() from public, anon, authenticated;
revoke all on function public.guard_order_money_columns() from public, anon, authenticated;
revoke all on function public.guard_proposal_field() from public, anon, authenticated;
revoke all on function public.landing_orders_set_no() from public, anon, authenticated;

-- ٤) فهارس على أعمدة القرار
create index if not exists run_stages_run_status_idx on public.run_stages (run_id, status);
create index if not exists approvals_ws_status_idx on public.approvals (workspace_id, status) where deleted_at is null;
create index if not exists projects_ws_status_idx on public.projects (workspace_id, status) where deleted_at is null;

-- ٣) scheduler
create extension if not exists pg_cron;

select cron.schedule(
  'stall-stale-runs',
  '*/15 * * * *',
  $$select public.stall_stale_runs(60)$$
);

select cron.schedule(
  'fail-abandoned-runs',
  '*/15 * * * *',
  $$select public.fail_abandoned_runs(60)$$
);

commit;
