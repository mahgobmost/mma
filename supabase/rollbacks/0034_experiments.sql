-- rollback 0034_experiments — removes only what 0034 created.
begin;
drop policy if exists experiment_variants_all on experiment_variants;
drop policy if exists experiments_all on experiments;
drop table if exists experiment_variants;
drop table if exists experiments;
commit;
