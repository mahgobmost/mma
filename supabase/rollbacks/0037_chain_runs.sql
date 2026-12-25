-- rollback 0037_chain_runs — removes only what 0037 created.
begin;
drop policy if exists chain_runs_all on chain_runs;
drop table if exists chain_runs;
commit;
