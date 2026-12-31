-- DESTRUCTIVE: drops benchmark_runs · benchmark_cases · prompt_runs. A rollback that drops a table is destructive by nature — an empty table today can hold rows tomorrow. Requires a backup and an explicit decision.
--
-- `scripts/rollback-guard.mjs` refuses to run it without --i-know-this-deletes-data, and
-- `npm run check` fails if a rollback outside this folder drops a table.
-- Rollback for 0032.
drop policy if exists benchmark_runs_write on benchmark_runs;
drop policy if exists benchmark_runs_select on benchmark_runs;
drop policy if exists benchmark_cases_write on benchmark_cases;
drop policy if exists benchmark_cases_select on benchmark_cases;
drop policy if exists prompt_runs_write on prompt_runs;
drop policy if exists prompt_runs_select on prompt_runs;
drop table if exists benchmark_runs;
drop table if exists benchmark_cases;
drop table if exists prompt_runs;
