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
-- The count is checked before anything is written. The predicate is a guess about how the rows are named;
-- the count is the fact that says whether the guess is right, and a migration that would delete the wrong
-- rows is worse than one that refuses to run.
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

  if matching <> 32 then
    raise exception 'expected 32 test agent rows, found % — nothing was deleted', matching;
  end if;

  update agent_definitions
     set deleted_at = now()
   where deleted_at is null
     and (name = 'ROLE' or key like 'custom-agent\_%');
end $$;

commit;
