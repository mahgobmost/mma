-- Rollback for 0039: drops only what 0039 added.
begin;
drop index if exists copy_drafts_combination_idx;
alter table copy_drafts drop column if exists combination;
alter table copy_drafts drop column if exists platform;
alter table copy_drafts drop column if exists objection;
alter table copy_drafts drop column if exists awareness;
alter table copy_drafts drop column if exists segment;
commit;
