-- A parked stage needs a legal way in and a legal way out.
--
-- `0070` added `needs_user` as a stage status, but the transition guard from `0008` only knows the
-- old states, so `rejected → needs_user` was refused by the trigger and the stage stayed `rejected`
-- — the run then parked it again on every call. Found by re-running the chain, not by reading the
-- code: the API said «اتعلّمت محتاجة تدخل منك» while the row had not moved.
--
-- What this allows, and nothing else:
--   rejected → needs_user   (the attempts are spent; a person takes it)
--   needs_user → running    (the person retries it)
--   done/flagged → needs_user is NOT added: a finished stage is not parked.
begin;

create or replace function guard_run_stage_transition() returns trigger language plpgsql as $$
begin
  if old.status is distinct from new.status then
    if not (
      (old.status = 'pending'    and new.status in ('running','stale')) or
      (old.status = 'running'    and new.status in ('done','rejected','flagged')) or
      (old.status = 'done'       and new.status in ('stale','rejected')) or
      (old.status = 'rejected'   and new.status in ('running','needs_user')) or
      (old.status = 'flagged'    and new.status = 'running') or
      (old.status = 'needs_user' and new.status = 'running') or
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
