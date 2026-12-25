-- Rollback for 0032.
begin;
drop policy if exists benchmark_runs_write on benchmark_runs;
drop policy if exists benchmark_runs_select on benchmark_runs;
drop policy if exists benchmark_cases_write on benchmark_cases;
drop policy if exists benchmark_cases_select on benchmark_cases;
drop policy if exists prompt_runs_write on prompt_runs;
drop policy if exists prompt_runs_select on prompt_runs;
drop table if exists benchmark_runs;
drop table if exists benchmark_cases;
drop table if exists prompt_runs;
commit;
