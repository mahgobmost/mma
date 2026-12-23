-- Rollback for 0025: remove the Offer Architect and put the stage numbers back.
begin;

delete from agent_versions v using agent_definitions d
 where d.id = v.agent_definition_id and d.key = 'agent_27';
delete from agent_definitions where key = 'agent_27';

update agent_definitions set order_no = order_no - 1, updated_at = now() where order_no >= 18;

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.run_stages'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%stage_no%'
  loop
    execute format('alter table public.run_stages drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.run_stages
  add constraint run_stages_stage_no_check check (stage_no between 1 and 26);

commit;
