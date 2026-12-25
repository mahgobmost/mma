-- rollback 0035_layer_runs_and_copies — removes only what 0035 created.
begin;
drop policy if exists copy_drafts_all on copy_drafts;
drop policy if exists layer_runs_all on layer_runs;
drop table if exists copy_drafts;
drop table if exists layer_runs;
commit;
