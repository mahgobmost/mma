-- Additive only: five nullable columns on copy_drafts so a copy can say which combination of the
-- skill library produced it (segment × angle × awareness × objection × framework × platform), not
-- just framework/angle/hook. The owner's rule is that a generated output which is not stored is a
-- lost output, and a combination that is not stored cannot be measured.
begin;

alter table copy_drafts add column if not exists segment text;
alter table copy_drafts add column if not exists awareness text;
alter table copy_drafts add column if not exists objection text;
alter table copy_drafts add column if not exists platform text;
alter table copy_drafts add column if not exists combination text;

create index if not exists copy_drafts_combination_idx on copy_drafts (project_id, combination);

commit;
