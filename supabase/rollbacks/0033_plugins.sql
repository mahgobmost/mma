-- rollback 0033_plugins — removes only what 0033 created.
begin;
drop policy if exists plugin_runs_all on plugin_runs;
drop policy if exists plugins_all on plugins;
drop table if exists plugin_runs;
drop table if exists plugins;
commit;
