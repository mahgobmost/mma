-- 0179_stamp_created_by_rollback.sql
-- بيرجّع التزوير على الـ٢٣ جدول. مفيش داتا بتترجع. مفيش begin/commit هنا.
drop trigger if exists stamp_created_by on public.benchmark_cases;
drop trigger if exists stamp_created_by on public.ceo_memory;
drop trigger if exists stamp_created_by on public.copy_drafts;
drop trigger if exists stamp_created_by on public.coupons;
drop trigger if exists stamp_created_by on public.experiment_variants;
drop trigger if exists stamp_created_by on public.experiments;
drop trigger if exists stamp_created_by on public.jobs;
drop trigger if exists stamp_created_by on public.landing_pages;
drop trigger if exists stamp_created_by on public.landing_templates;
drop trigger if exists stamp_created_by on public.layer_runs;
drop trigger if exists stamp_created_by on public.order_emails;
drop trigger if exists stamp_created_by on public.order_tracking_events;
drop trigger if exists stamp_created_by on public.org_members;
drop trigger if exists stamp_created_by on public.organization_api_keys;
drop trigger if exists stamp_created_by on public.playbooks;
drop trigger if exists stamp_created_by on public.plugins;
drop trigger if exists stamp_created_by on public.project_assets;
drop trigger if exists stamp_created_by on public.project_plans;
drop trigger if exists stamp_created_by on public.prompt_runs;
drop trigger if exists stamp_created_by on public.schedules;
drop trigger if exists stamp_created_by on public.stage_output_versions;
drop trigger if exists stamp_created_by on public.store_returns;
drop trigger if exists stamp_created_by on public.workflows;
drop function if exists public.stamp_created_by();
