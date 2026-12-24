-- Rollback for 0028: drop the two columns the migration added.
--
-- Nothing else changed, so nothing else has to be undone. The data in these columns is lost
-- on rollback by definition — that is what rolling the migration back means — and the
-- columns are new, so no earlier code path ever read them.
begin;

alter table public.stage_outputs drop column if exists recommendations;
alter table public.stage_outputs drop column if exists reasoning;

commit;
