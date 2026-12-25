-- Rollback for 0040: drops only what 0040 added.
begin;
drop table if exists hook_library;
commit;
