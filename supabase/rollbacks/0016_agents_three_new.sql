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

-- The old numbering, restored exactly: the sixteen agents that were here before this
-- migration get their original order_no back, so a rollback leaves the roster as it was.
update agent_definitions d
   set order_no = m.old_no, updated_at = now()
  from (values
    ('agent_8', 8), ('agent_9', 9), ('agent_10', 10), ('agent_11', 11),
    ('agent_12', 12), ('agent_13', 13), ('agent_14', 14), ('agent_15', 15),
    ('agent_16', 16), ('agent_17', 17), ('agent_18', 18), ('agent_19', 19),
    ('agent_20', 20), ('agent_21', 21), ('agent_22', 22), ('agent_23', 23)
  ) as m(key, old_no)
 where d.key = m.key;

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
