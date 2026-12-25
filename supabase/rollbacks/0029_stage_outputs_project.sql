-- Rollback of 0029: the column goes away; the link through runs remains, which is where it was.
begin;
drop index if exists stage_outputs_project_idx;
alter table stage_outputs drop column if exists project_id;
commit;
