-- rollback 0038_copy_provenance — removes only what 0038 added.
begin;
alter table copy_drafts drop column if exists hook_type;
alter table copy_drafts drop column if exists angle;
alter table copy_drafts drop column if exists framework;
commit;
