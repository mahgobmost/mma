begin;
drop policy if exists set_write_editor on public.settings;
drop policy if exists landing_orders_delete_owner on public.landing_orders;
drop policy if exists plugin_runs_write_needs_editor on public.plugin_runs;
drop policy if exists organization_usage_no_update on public.organization_usage;
commit;
