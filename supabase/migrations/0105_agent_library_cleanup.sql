-- The library's test rows, removed without guessing which ones they are.
--
-- The agent library grew two kinds of row that are not agents: copies made while testing the clone
-- button, and rows whose name is the first line of a prompt rather than an agent's name. They sit in the
-- roster, so a run builds stages for them, and they push real agents down the list.
--
-- Deleting is a soft delete on purpose: `agent_versions`, `run_stages` and `stage_calls` point at these
-- rows, and a hard delete would either break those references or take the history with it. A row with
-- `deleted_at` set leaves the roster (the run route and the library both read `deleted_at is null`) and
-- keeps every call it ever made readable.
--
-- The count is checked before anything is written, but only for the failure that means the predicate is
-- wrong: zero. It was written as «must be exactly 32», and the database it ran against held 64 — four
-- seed batches, not one — so the migration refused to run on a shop that had exactly the rows it was
-- meant to remove. A fixed number is a fact about one database on one afternoon; the predicate is the
-- rule. Zero matches means the rule is wrong and nothing is written; any other number is reported and
-- removed.
begin;

do $$
declare
  matching integer;
begin
  select count(*) into matching
    from agent_definitions
   where deleted_at is null
     and (name = 'ROLE' or key like 'custom-agent\_%');

  raise notice 'agent rows matching the test-data predicate: %', matching;

  if matching = 0 then
    raise exception 'the test-data predicate matched nothing — the naming rule changed, nothing was deleted';
  end if;

  raise notice 'soft-deleting % test agent rows', matching;

  update agent_definitions
     set deleted_at = now()
   where deleted_at is null
     and (name = 'ROLE' or key like 'custom-agent\_%');
end $$;

commit;
