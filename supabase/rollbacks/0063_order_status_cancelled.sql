-- Undo 0063. It cannot know which rows were `cancelled` before the run, so it rewrites none: putting
-- the old spelling back on rows that never had it would be a guess. The data change is one-way.
begin;
select 1;
commit;
