-- 0179_stamp_created_by.sql
-- B2-9 ب-٢: ٢٣ جدول فيهم عمود created_by وعليهم INSERT policy، ومن غير set_tenant_columns —
--   فكانوا بياخدوا created_by من العميل زي ما هو. جرّبت ٤ منهم (coupons · jobs · playbooks · schedules)
--   وكلهم حفظوا الاسم المزوّر. الدالة دي بتخلي المستخدم الحقيقي هو اللي بيتكتب.
--   الـservice role (auth.uid() = null) بيفضل يكتب اللي بيبعته — زي ما هو.
create or replace function public.stamp_created_by()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists stamp_created_by on public.benchmark_cases;
create trigger stamp_created_by before insert on public.benchmark_cases
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.ceo_memory;
create trigger stamp_created_by before insert on public.ceo_memory
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.copy_drafts;
create trigger stamp_created_by before insert on public.copy_drafts
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.coupons;
create trigger stamp_created_by before insert on public.coupons
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.experiment_variants;
create trigger stamp_created_by before insert on public.experiment_variants
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.experiments;
create trigger stamp_created_by before insert on public.experiments
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.jobs;
create trigger stamp_created_by before insert on public.jobs
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.landing_pages;
create trigger stamp_created_by before insert on public.landing_pages
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.landing_templates;
create trigger stamp_created_by before insert on public.landing_templates
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.layer_runs;
create trigger stamp_created_by before insert on public.layer_runs
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.order_emails;
create trigger stamp_created_by before insert on public.order_emails
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.order_tracking_events;
create trigger stamp_created_by before insert on public.order_tracking_events
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.org_members;
create trigger stamp_created_by before insert on public.org_members
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.organization_api_keys;
create trigger stamp_created_by before insert on public.organization_api_keys
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.playbooks;
create trigger stamp_created_by before insert on public.playbooks
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.plugins;
create trigger stamp_created_by before insert on public.plugins
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.project_assets;
create trigger stamp_created_by before insert on public.project_assets
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.project_plans;
create trigger stamp_created_by before insert on public.project_plans
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.prompt_runs;
create trigger stamp_created_by before insert on public.prompt_runs
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.schedules;
create trigger stamp_created_by before insert on public.schedules
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.stage_output_versions;
create trigger stamp_created_by before insert on public.stage_output_versions
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.store_returns;
create trigger stamp_created_by before insert on public.store_returns
  for each row execute function public.stamp_created_by();

drop trigger if exists stamp_created_by on public.workflows;
create trigger stamp_created_by before insert on public.workflows
  for each row execute function public.stamp_created_by();
