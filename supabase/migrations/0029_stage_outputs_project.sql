-- 0029_stage_outputs_project — every stored output names its project directly.
--
-- Why: a stage output was linked to its project only through run_stages → runs. That join is
-- correct but it is not a key: a query that starts from an output (the report, an export, a
-- proposal) has to walk three tables to find out whose work it is, and a run deleted by mistake
-- takes the link with it. This stores the project on the row, backfilled from the run, and keeps
-- it in step with a trigger-free rule: the route writes it on insert.
--
-- Rollback: supabase/rollbacks/0029_stage_outputs_project.sql

begin;

alter table stage_outputs add column if not exists project_id uuid references projects(id) on delete cascade;

update stage_outputs o
   set project_id = r.project_id
  from run_stages s
  join runs r on r.id = s.run_id
 where s.id = o.run_stage_id
   and o.project_id is null;

-- A row that cannot be traced to a project is a row nobody can report on.
delete from stage_outputs where project_id is null;

alter table stage_outputs alter column project_id set not null;

create index if not exists stage_outputs_project_idx on stage_outputs (project_id, created_at desc);

commit;
