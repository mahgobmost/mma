-- Rollback for 0041: drops only what 0041 added.
begin;
drop table if exists hook_templates;
drop table if exists vocab_values;
commit;
