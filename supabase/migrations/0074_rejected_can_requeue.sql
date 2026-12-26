-- A rejected stage can be put back in the queue by a person.
--
-- The run screen can requeue a `needs_user` stage, but a stage that the old retry branch marked
-- `rejected` with no model call behind it had no legal way back: the guard only allowed
-- `rejected → running`, and running means "a call is happening now". `rejected → pending` is the
-- honest edge — the stage goes back to waiting, with its reason kept.
--
-- This migration only replaces the guard function; nothing else changes.
begin;

create or replace function guard_run_stage_transition() returns trigger language plpgsql as $$
begin
  if old.status is distinct from new.status then
    if not (
      (old.status = 'pending'    and new.status in ('running','stale')) or
      (old.status = 'running'    and new.status in ('done','rejected','flagged')) or
      (old.status = 'done'       and new.status in ('stale','rejected')) or
      (old.status = 'rejected'   and new.status in ('running','needs_user','pending')) or
      (old.status = 'flagged'    and new.status = 'running') or
      (old.status = 'needs_user' and new.status in ('running','pending')) or
      (old.status = 'stale'      and new.status = 'running')
    ) then
      raise exception 'invalid_stage_transition:%->%', old.status, new.status;
    end if;
  end if;
  if new.status = 'running' then
    new.started_at := coalesce(new.started_at, now());
    new.rounds := least(old.rounds + 1, 2);
  end if;
  if new.status in ('done','rejected','flagged','needs_user') then
    new.finished_at := coalesce(new.finished_at, now());
  end if;
  new.updated_at := now();
  return new;
end $$;

commit;
