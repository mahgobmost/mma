-- DESTRUCTIVE: drops run_stages and stage_outputs which holds real rows. Not for routine rollback. Requires a backup and an explicit decision.
--
-- It lives in `destructive/` on purpose: the folder is the warning. `scripts/rollback-guard.mjs`
-- refuses to run it without --i-know-this-deletes-data, and `npm run check` fails if this line
-- goes missing.
-- rollback for 0008_agents_runs
drop trigger if exists run_stages_stale_later on run_stages;
drop trigger if exists run_stages_transition_guard on run_stages;
drop trigger if exists runs_transition_guard on runs;
drop trigger if exists set_tenant_stage_outputs on stage_outputs;
drop trigger if exists set_tenant_run_stages on run_stages;
drop trigger if exists set_tenant_runs on runs;
drop trigger if exists set_tenant_agent_versions on agent_versions;
drop trigger if exists set_tenant_agent_definitions on agent_definitions;
drop function if exists stale_later_stages();
drop function if exists guard_run_stage_transition();
drop function if exists guard_run_transition();
drop table if exists stage_outputs;
drop table if exists run_stages;
drop table if exists runs;
drop table if exists agent_versions;
drop table if exists agent_definitions;
drop type if exists run_stage_status;
drop type if exists run_status;
drop type if exists run_mode;
