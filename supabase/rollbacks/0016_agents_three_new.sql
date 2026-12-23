-- Rollback for 0016_agents_three_new.
--
-- Order matters: a run may already have stages 24–26, and the old `between 1 and 23`
-- bound cannot be restored while they exist. So the stage rows for the three agents go
-- first, with their outputs, and the constraint is restored afterwards. Those stage rows
-- are removed on purpose: keeping a stage for an agent that no longer exists would leave
-- the run screen pointing at a definition nobody can read.

delete from stage_outputs
where run_stage_id in (
  select id from run_stages where agent_key in ('agent_24', 'agent_25', 'agent_26')
);

delete from run_stages where agent_key in ('agent_24', 'agent_25', 'agent_26');

delete from agent_definitions where key in ('agent_24', 'agent_25', 'agent_26');

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.run_stages'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%stage_no%'
  loop
    execute format('alter table public.run_stages drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.run_stages
  add constraint run_stages_stage_no_check check (stage_no between 1 and 23);
